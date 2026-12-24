import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Row = {
  id: string;
  kind: string;
  name: string;
  position: number;
  hidden: boolean;
};
type Where = {
  id?: string | { not: string };
  kind?: string;
  name?: { equals: string; mode?: string };
};

const { db } = vi.hoisted(() => ({
  db: { rows: [] as Row[], locks: [] as unknown[] },
}));

vi.mock("@/lib/db", () => {
  const matches = (row: Row, { id, kind, name }: Where) => {
    if (typeof id === "string" && row.id !== id) return false;
    if (typeof id === "object" && row.id === id.not) return false;
    if (kind !== undefined && row.kind !== kind) return false;
    if (!name) return true;
    return name.mode === "insensitive"
      ? row.name.toLowerCase() === name.equals.toLowerCase()
      : row.name === name.equals;
  };
  const find = (where: Where = {}) =>
    db.rows.filter((row) => matches(row, where));
  const customRequestOption = {
    findMany: vi.fn(async ({ where, select }: { where?: Where; select: object }) =>
      find(where)
        .sort(
          (a, b) => a.position - b.position || a.name.localeCompare(b.name),
        )
        // Like the database: only the selected columns come back.
        .map((row) =>
          Object.fromEntries(
            Object.entries(row).filter(([column]) => column in select),
          ),
        ),
    ),
    findUnique: vi.fn(async ({ where }: { where: Where }) => find(where)[0] ?? null),
    findFirst: vi.fn(async ({ where }: { where: Where }) => find(where)[0] ?? null),
    aggregate: vi.fn(async ({ where }: { where: Where }) => {
      const rows = find(where);
      return {
        _count: { _all: rows.length },
        _max: {
          position: rows.length
            ? Math.max(...rows.map(({ position }) => position))
            : null,
        },
      };
    }),
    create: vi.fn(async ({ data }: { data: Omit<Row, "id" | "hidden"> }) => {
      const row = { ...data, id: `new-${db.rows.length}`, hidden: false };
      db.rows.push(row);
      return { id: row.id };
    }),
    update: vi.fn(async ({ where, data }: { where: Where; data: Partial<Row> }) =>
      Object.assign(find(where)[0], data),
    ),
    updateMany: vi.fn(
      async ({ where, data }: { where: Where; data: Partial<Row> }) => {
        const rows = find(where);
        for (const row of rows) Object.assign(row, data);
        return { count: rows.length };
      },
    ),
  };
  const tx = {
    customRequestOption,
    $executeRaw: vi.fn(async (_sql: TemplateStringsArray, key: unknown) => {
      db.locks.push(key);
      return 1;
    }),
  };
  return {
    prisma: {
      customRequestOption,
      $transaction: vi.fn(async (work: (client: typeof tx) => unknown) =>
        work(tx),
      ),
    },
  };
});

import {
  createCustomOption,
  getCustomOrderOptions,
  listAdminCustomOptions,
  moveCustomOption,
  renameCustomOption,
  setCustomOptionHidden,
} from "@/lib/custom-request-options";
import { MAX_CUSTOM_OPTIONS_PER_KIND } from "@/lib/custom-request-options-schema";

const option = (
  id: string,
  kind: string,
  name: string,
  position: number,
  hidden = false,
): Row => ({ id, kind, name, position, hidden });

const themeNames = async () =>
  (await listAdminCustomOptions()).THEME.map(({ name }) => name);

beforeEach(() => {
  db.locks = [];
  db.rows = [
    option("t3", "THEME", "Wedding", 2),
    option("t1", "THEME", "Birthday", 0),
    option("t2", "THEME", "Eid", 1, true),
    option("c1", "COLOUR", "Red", 0),
  ];
});

describe("reading the lists", () => {
  it("offers customers only the names that are not hidden, in order", async () => {
    await expect(getCustomOrderOptions()).resolves.toEqual({
      productTypes: [],
      themes: ["Birthday", "Wedding"],
      colours: ["Red"],
      sizes: [],
    });
  });

  it("still shows hidden names to the admin", async () => {
    expect((await listAdminCustomOptions()).THEME).toContainEqual({
      id: "t2",
      name: "Eid",
      hidden: true,
    });
  });
});

describe("createCustomOption", () => {
  it("adds a name at the end, under a lock for that list", async () => {
    await expect(createCustomOption("THEME", "Animals")).resolves.toEqual({
      status: "ok",
    });
    expect(await themeNames()).toEqual(["Birthday", "Eid", "Wedding", "Animals"]);
    expect(db.locks).toEqual(["custom-option:THEME"]);
  });

  it("refuses a name that differs only in capitals, even a hidden one", async () => {
    await expect(createCustomOption("THEME", "EID")).resolves.toEqual({
      status: "name_taken",
    });
    expect(db.rows).toHaveLength(4);
  });

  it("does not read % or _ in a name as a wildcard", async () => {
    db.rows.push(option("t4", "THEME", "A-4", 3));
    await expect(createCustomOption("THEME", "A_4")).resolves.toEqual({
      status: "ok",
    });
  });

  it("allows the same name in another list", async () => {
    await expect(createCustomOption("COLOUR", "Eid")).resolves.toEqual({
      status: "ok",
    });
  });

  it("refuses a new name once the list is full, counting only that list", async () => {
    for (let i = 1; i < MAX_CUSTOM_OPTIONS_PER_KIND; i += 1) {
      db.rows.push(option(`c-${i}`, "COLOUR", `Colour ${i}`, i));
    }
    await expect(createCustomOption("COLOUR", "Teal")).resolves.toEqual({
      status: "full",
    });
    await expect(createCustomOption("THEME", "Animals")).resolves.toEqual({
      status: "ok",
    });
  });
});

describe("renameCustomOption", () => {
  it("refuses another option's name but allows new capitals on its own", async () => {
    await expect(renameCustomOption("t1", "wedding")).resolves.toEqual({
      status: "name_taken",
    });
    await expect(renameCustomOption("t1", "BIRTHDAY")).resolves.toEqual({
      status: "ok",
    });
    expect(await themeNames()).toEqual(["BIRTHDAY", "Eid", "Wedding"]);
  });
});

describe("setCustomOptionHidden", () => {
  it("shows a hidden name to customers again", async () => {
    await setCustomOptionHidden("t2", false);
    expect((await getCustomOrderOptions()).themes).toContain("Eid");
  });
});

describe("moveCustomOption", () => {
  it.each([
    ["up", "t3", ["Birthday", "Wedding", "Eid"]],
    ["down", "t1", ["Eid", "Birthday", "Wedding"]],
  ] as const)("moves one place %s", async (direction, id, expected) => {
    await expect(moveCustomOption(id, direction)).resolves.toEqual({
      status: "ok",
    });
    expect(await themeNames()).toEqual(expected);
  });

  it.each([
    ["up", "t1"],
    ["down", "t3"],
  ] as const)("stays put when moved %s at the end", async (direction, id) => {
    await expect(moveCustomOption(id, direction)).resolves.toEqual({
      status: "ok",
    });
    expect(await themeNames()).toEqual(["Birthday", "Eid", "Wedding"]);
  });
});

it("reports an option that no longer exists", async () => {
  const notFound = { status: "not_found" };
  await expect(renameCustomOption("gone", "Animals")).resolves.toEqual(notFound);
  await expect(setCustomOptionHidden("gone", true)).resolves.toEqual(notFound);
  await expect(moveCustomOption("gone", "up")).resolves.toEqual(notFound);
});
