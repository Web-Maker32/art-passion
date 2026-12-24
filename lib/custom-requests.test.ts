import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Row = {
  id: string;
  reference: string;
  idempotencyKey: string;
  customerPhone: string;
  createdAt: Date;
  customerName: string;
  customerEmail: string | null;
  itemIdea: string;
  quantity: number;
  coloursSize: string | null;
  baseProductSlug: string | null;
  baseProductTitle: string | null;
  colours: string[];
  itemsInside: unknown;
  neededBy: Date | null;
  budget: number | null;
  notes: string | null;
};

const { db } = vi.hoisted(() => ({
  db: {
    rows: [] as Row[],
    locks: [] as string[],
    failNextCreateWithP2002: false,
    deleteCalls: [] as unknown[],
    images: [] as Array<{ publicId: string; position: number }>,
    product: null as null | { title: string },
    requestFound: true,
    imageCreateError: null as null | "P2002" | "P2003",
    destroyed: [] as string[],
    destroyedAccess: [] as Array<string | undefined>,
    destroyOk: true,
  },
}));

vi.mock("@/lib/storage", () => ({
  storage: {
    uploadImage: vi.fn(),
    destroyImage: vi.fn(async (publicId: string, access?: string) => {
      db.destroyed.push(publicId);
      db.destroyedAccess.push(access);
      return db.destroyOk ? { ok: true } : { ok: false, error: "kept" };
    }),
  },
}));

vi.mock("@/lib/db", async () => {
  const { Prisma } = await import("@/generated/prisma/client");
  const customRequest = {
    findUnique: vi.fn(
      async ({ where }: { where: { idempotencyKey?: string; reference?: string } }) => {
        const row = db.rows.find((r) =>
          where.idempotencyKey !== undefined
            ? r.idempotencyKey === where.idempotencyKey
            : r.reference === where.reference,
        );
        return row ? { id: row.id, reference: row.reference } : null;
      },
    ),
    findMany: vi.fn(
      async ({
        where,
      }: {
        where: { customerPhone: string; createdAt: { gte: Date } };
      }) =>
        db.rows
          .filter(
            (r) =>
              r.customerPhone === where.customerPhone &&
              r.createdAt >= where.createdAt.gte,
          )
          .reverse(),
    ),
    create: vi.fn(async ({ data }: { data: Omit<Row, "id" | "createdAt"> }) => {
      if (db.failNextCreateWithP2002) {
        db.failNextCreateWithP2002 = false;
        throw new Prisma.PrismaClientKnownRequestError("Unique", {
          code: "P2002",
          clientVersion: "test",
        });
      }
      const row = { ...data, id: `id-${db.rows.length + 1}`, createdAt: new Date() };
      db.rows.push(row);
      return { id: row.id, reference: row.reference };
    }),
    deleteMany: vi.fn(async (args: unknown) => {
      db.deleteCalls.push(args);
      return { count: 1 };
    }),
    findFirst: vi.fn(async () =>
      db.requestFound ? { images: db.images.map((i) => ({ publicId: i.publicId })) } : null,
    ),
  };
  const customRequestImage = {
    create: vi.fn(async () => {
      if (db.imageCreateError) {
        throw new Prisma.PrismaClientKnownRequestError("Constraint", {
          code: db.imageCreateError,
          clientVersion: "test",
        });
      }
      return { id: "img-1" };
    }),
  };
  const tx = {
    customRequest,
    $executeRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      db.locks.push(`${strings.join("?")}|${values.join(",")}`);
      return 1;
    }),
  };
  return {
    prisma: {
      product: { findFirst: vi.fn(async () => db.product) },
      customRequest,
      customRequestImage,
      $transaction: vi.fn(async (work: (client: typeof tx) => unknown) =>
        work(tx),
      ),
    },
  };
});

import { customRequestFieldsSchema } from "@/lib/custom-request-schema";
import {
  commitCustomRequestImage,
  createCustomRequest,
  customRequestSearchWhere,
  deleteCustomRequest,
  DUPLICATE_WINDOW_MS,
  generateCustomRequestReference,
} from "@/lib/custom-requests";

const details = customRequestFieldsSchema.parse({
  customerName: "Ayesha Khan",
  customerPhone: "03001234567",
  productType: "Name banner",
  itemIdea: "Felt name banner",
  quantity: "2",
  budget: "2500",
});

beforeEach(() => {
  db.rows = [];
  db.locks = [];
  db.failNextCreateWithP2002 = false;
  db.deleteCalls = [];
});

describe("generateCustomRequestReference", () => {
  it("uses CR-<Pakistan year>-<6 unambiguous characters>", () => {
    const reference = generateCustomRequestReference(
      new Date("2026-12-31T20:00:00Z"),
    );
    // 20:00 UTC on 31 Dec is already 2027 in Pakistan.
    expect(reference).toMatch(/^CR-2027-[23456789A-HJ-NP-Z]{6}$/);
  });
});

describe("createCustomRequest", () => {
  it("saves a new request under a per-phone lock", async () => {
    const result = await createCustomRequest(details, "key-1");
    expect(result.status).toBe("created");
    if (result.status !== "created") return;
    expect(result.reference).toMatch(/^CR-\d{4}-[A-Z0-9]{6}$/);
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0]).toMatchObject({
      customerPhone: "+923001234567",
      budget: 2500,
      customerEmail: null,
      idempotencyKey: "key-1",
    });
    expect(db.locks).toEqual([
      expect.stringContaining("pg_advisory_xact_lock"),
    ]);
    expect(db.locks[0]).toContain("custom-request:+923001234567");
  });

  it("returns the first reference when the same submission arrives again", async () => {
    const first = await createCustomRequest(details, "key-1");
    const again = await createCustomRequest(
      { ...details, notes: "changed" },
      "key-1",
    );
    expect(again).toEqual({ ...first, status: "duplicate" });
    expect(db.rows).toHaveLength(1);
  });

  it("treats identical details from the same phone within 10 minutes as one request", async () => {
    const first = await createCustomRequest(details, "key-1");
    const repeat = await createCustomRequest(details, "key-2");
    expect(repeat).toEqual({ ...first, status: "duplicate" });
    expect(db.rows).toHaveLength(1);
  });

  it("saves a new request when the details differ", async () => {
    await createCustomRequest(details, "key-1");
    const other = await createCustomRequest(
      { ...details, quantity: 3 },
      "key-2",
    );
    expect(other.status).toBe("created");
    expect(db.rows).toHaveLength(2);
  });

  it("saves identical details again once the window has passed", async () => {
    await createCustomRequest(details, "key-1");
    db.rows[0].createdAt = new Date(Date.now() - DUPLICATE_WINDOW_MS - 1000);
    const later = await createCustomRequest(details, "key-2");
    expect(later.status).toBe("created");
  });

  it("retries once after losing a unique-index race", async () => {
    db.failNextCreateWithP2002 = true;
    const result = await createCustomRequest(details, "key-1");
    expect(result.status).toBe("created");
    expect(db.rows).toHaveLength(1);
  });
});

describe("deleteCustomRequest", () => {
  beforeEach(() => {
    db.deleteCalls = [];
    db.images = [];
    db.requestFound = true;
    db.destroyed = [];
    db.destroyOk = true;
  });

  it("only deletes when the typed reference matches the stored one", async () => {
    await expect(deleteCustomRequest("id-1", " cr-2026-abcdef ")).resolves.toBe(
      "deleted",
    );
    expect(db.deleteCalls).toEqual([
      { where: { id: "id-1", reference: "CR-2026-ABCDEF" } },
    ]);
  });

  it("deletes nothing when the reference does not match", async () => {
    db.requestFound = false;
    await expect(deleteCustomRequest("id-1", "CR-2026-WRONG1")).resolves.toBe(
      "not_found",
    );
    expect(db.deleteCalls).toEqual([]);
  });

  it("deletes the photos from storage before the request", async () => {
    db.images = [
      { publicId: "art-passion/custom-requests/a", position: 0 },
      { publicId: "art-passion/custom-requests/b", position: 1 },
    ];
    await expect(deleteCustomRequest("id-1", "CR-2026-ABCDEF")).resolves.toBe(
      "deleted",
    );
    expect([...new Set(db.destroyed)]).toEqual([
      "art-passion/custom-requests/a",
      "art-passion/custom-requests/b",
    ]);
    expect(db.deleteCalls).toHaveLength(1);
  });

  it("deletes the private and the public copy of a photo", async () => {
    db.destroyedAccess = [];
    db.images = [{ publicId: "a", position: 0 }];
    await deleteCustomRequest("id-1", "CR-2026-ABCDEF");
    expect(db.destroyedAccess).toEqual(["authenticated", "upload"]);
  });

  it("keeps the request when storage does not confirm a photo deletion", async () => {
    db.images = [{ publicId: "art-passion/custom-requests/a", position: 0 }];
    db.destroyOk = false;
    await expect(deleteCustomRequest("id-1", "CR-2026-ABCDEF")).resolves.toBe(
      "storage_failed",
    );
    expect(db.deleteCalls).toEqual([]);
  });
});

describe("commitCustomRequestImage", () => {
  const asset = {
    publicId: "art-passion/custom-requests/x",
    url: "https://res.cloudinary.com/test-cloud/image/upload/art-passion/custom-requests/x.jpg",
    bytes: 1000,
    format: "jpg",
  } as Parameters<typeof commitCustomRequestImage>[0]["asset"];

  beforeEach(() => {
    db.imageCreateError = null;
  });

  it("saves a photo in positions 0 to 2 only", async () => {
    await expect(
      commitCustomRequestImage({ requestId: "id-1", position: 2, asset }),
    ).resolves.toEqual({ status: "ok" });
    await expect(
      commitCustomRequestImage({ requestId: "id-1", position: 3, asset }),
    ).resolves.toEqual({ status: "full" });
  });

  it("reports a taken position (the 3-photo index) and a missing request", async () => {
    db.imageCreateError = "P2002";
    await expect(
      commitCustomRequestImage({ requestId: "id-1", position: 0, asset }),
    ).resolves.toEqual({ status: "taken" });
    db.imageCreateError = "P2003";
    await expect(
      commitCustomRequestImage({ requestId: "gone", position: 0, asset }),
    ).resolves.toEqual({ status: "not_found" });
  });
});

describe("customRequestSearchWhere", () => {
  it("is empty for a blank search", () => {
    expect(customRequestSearchWhere("   ")).toBeNull();
    expect(customRequestSearchWhere(undefined)).toBeNull();
  });

  it("searches reference, name and phone, and matches a typed local number", () => {
    const where = customRequestSearchWhere(" 0300 1234567 ");
    expect(where?.OR).toEqual([
      { reference: { contains: "0300 1234567", mode: "insensitive" } },
      { customerName: { contains: "0300 1234567", mode: "insensitive" } },
      { customerPhone: { contains: "0300 1234567", mode: "insensitive" } },
      { customerPhone: "+923001234567" },
    ]);
  });

  it("caps the search length", () => {
    const where = customRequestSearchWhere("a".repeat(200));
    expect(where?.OR?.[0]).toEqual({
      reference: { contains: "a".repeat(64), mode: "insensitive" },
    });
  });
});

describe("gift wrapping is saved with a custom request", () => {
  it("stores the choice and the message", async () => {
    await createCustomRequest(
      { ...details, giftWrap: true, giftNote: "Love from Ammi" },
      "key-gift",
    );
    expect(db.rows[0]).toMatchObject({ giftWrap: true, giftNote: "Love from Ammi" });
  });

  it("stores no message as null and gift wrapping as false by default", async () => {
    await createCustomRequest(details, "key-plain");
    expect(db.rows[0]).toMatchObject({ giftWrap: false, giftNote: null });
  });

  it("treats a changed gift choice as a different request, not a duplicate", async () => {
    await createCustomRequest(details, "key-1");
    const wrapped = await createCustomRequest({ ...details, giftWrap: true }, "key-2");
    expect(wrapped.status).toBe("created");
    expect(db.rows).toHaveLength(2);
  });
});

describe("starting from a shop product", () => {
  it("saves the shop's own title, not one from the browser", async () => {
    db.product = { title: "Felt Quiet Book" };
    await createCustomRequest(
      { ...details, baseProductSlug: "felt-book" },
      "key-product",
    );
    expect(db.rows[0]).toMatchObject({
      baseProductSlug: "felt-book",
      baseProductTitle: "Felt Quiet Book",
    });
  });

  it("saves nothing when the product is no longer published", async () => {
    db.product = null;
    await expect(
      createCustomRequest({ ...details, baseProductSlug: "gone" }, "key-gone"),
    ).resolves.toEqual({ status: "product_unavailable" });
    expect(db.rows).toHaveLength(0);
  });
});

describe("the new choices are saved", () => {
  it("joins listed and own colours, and treats changed items as a new request", async () => {
    const withItems = {
      ...details,
      colours: ["Pink"],
      otherColours: "mint",
      itemsInside: [{ name: "Letters", quantity: 4 }],
    };
    await createCustomRequest(withItems, "key-1");
    expect(db.rows[0]).toMatchObject({
      colours: ["Pink", "mint"],
      itemsInside: [{ name: "Letters", quantity: 4 }],
    });
    const same = await createCustomRequest(withItems, "key-2");
    expect(same.status).toBe("duplicate");
    const changed = await createCustomRequest(
      { ...withItems, itemsInside: [{ name: "Letters", quantity: 5 }] },
      "key-3",
    );
    expect(changed.status).toBe("created");
  });
});
