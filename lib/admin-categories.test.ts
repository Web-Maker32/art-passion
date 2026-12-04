import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { db } = vi.hoisted(() => ({
  db: {
    names: [] as string[],
    slugs: new Set<string>(),
    // Slugs another request "claims" between our check and our insert.
    raceSlugs: [] as string[],
    created: [] as Array<{ name: string; slug: string }>,
    // Product counts by category id, for deleteCategory.
    productCounts: new Map<string, number>(),
    deleted: [] as string[],
    deleteError: null as null | "P2003",
  },
}));

vi.mock("@/lib/db", async () => {
  const { Prisma } = await import("@/generated/prisma/client");
  return {
    prisma: {
      category: {
        findFirst: vi.fn(
          async ({ where }: { where: { name: { equals: string } } }) => {
            const wanted = where.name.equals.toLowerCase();
            return db.names.some((n) => n.toLowerCase() === wanted)
              ? { id: "existing" }
              : null;
          },
        ),
        findUnique: vi.fn(
          async ({ where }: { where: { slug?: string; id?: string } }) => {
            if (where.id !== undefined) {
              const count = db.productCounts.get(where.id);
              return count === undefined
                ? null
                : { _count: { products: count } };
            }
            return db.slugs.has(where.slug ?? "") ? { id: "taken" } : null;
          },
        ),
        delete: vi.fn(async ({ where }: { where: { id: string } }) => {
          if (db.deleteError) {
            throw new Prisma.PrismaClientKnownRequestError("Foreign key", {
              code: db.deleteError,
              clientVersion: "test",
            });
          }
          db.deleted.push(where.id);
          return { id: where.id };
        }),
        create: vi.fn(
          async ({ data }: { data: { name: string; slug: string } }) => {
            const raced = db.raceSlugs.shift();
            if (raced) db.slugs.add(raced);
            if (db.slugs.has(data.slug)) {
              throw new Prisma.PrismaClientKnownRequestError(
                "Unique constraint failed on the fields: (`slug`)",
                {
                  code: "P2002",
                  clientVersion: "test",
                  meta: { target: ["slug"] },
                },
              );
            }
            db.slugs.add(data.slug);
            db.names.push(data.name);
            db.created.push(data);
            return { id: `id-${data.slug}` };
          },
        ),
      },
    },
  };
});

import {
  categorySlugBase,
  createCategory,
  deleteCategory,
  hasLetterOrDigit,
} from "@/lib/admin-categories";

beforeEach(() => {
  db.names = [];
  db.slugs = new Set();
  db.raceSlugs = [];
  db.created = [];
});

describe("category slug base", () => {
  it("keeps Latin names readable", () => {
    expect(categorySlugBase("Wall Art")).toBe("wall-art");
  });

  it("uses the Latin part of a mixed name", () => {
    expect(categorySlugBase("Eid تحفے 2026")).toBe("eid-2026");
  });

  it("falls back to 'category' for an Urdu-only name", () => {
    expect(categorySlugBase("دیوار کی سجاوٹ")).toBe("category");
  });

  it("treats any script's letters or digits as usable", () => {
    expect(hasLetterOrDigit("تحفے")).toBe(true);
    expect(hasLetterOrDigit("۱۲")).toBe(true);
    expect(hasLetterOrDigit("★ — !!")).toBe(false);
  });
});

describe("createCategory", () => {
  it("numbers Urdu-only categories: category, category-2, category-3", async () => {
    await createCategory("دیوار کی سجاوٹ");
    await createCategory("تحفے");
    await createCategory("کارڈز");
    expect(db.created.map((c) => c.slug)).toEqual([
      "category",
      "category-2",
      "category-3",
    ]);
  });

  it("rejects a symbol-only name with its own result", async () => {
    await expect(createCategory("★ ★")).resolves.toEqual({
      status: "no_letters",
    });
    expect(db.created).toEqual([]);
  });

  it("still reports a duplicate name, ignoring case", async () => {
    db.names = ["Wall Art"];
    await expect(createCategory("wall art")).resolves.toEqual({
      status: "name_taken",
    });
  });

  it("retries with the next slug when another request takes it first", async () => {
    db.raceSlugs = ["category"];
    const result = await createCategory("تحفے");
    expect(result.status).toBe("created");
    expect(db.created).toEqual([{ name: "تحفے", slug: "category-2" }]);
  });

  it("gives up after three slug conflicts instead of looping", async () => {
    db.raceSlugs = ["category", "category-2", "category-3"];
    await expect(createCategory("تحفے")).rejects.toMatchObject({
      code: "P2002",
    });
  });
});

describe("deleteCategory", () => {
  beforeEach(() => {
    db.productCounts = new Map([
      ["empty", 0],
      ["used", 2],
    ]);
    db.deleted = [];
    db.deleteError = null;
  });

  it("deletes a category no product uses", async () => {
    await expect(deleteCategory("empty")).resolves.toEqual({
      status: "deleted",
      message: "Category deleted.",
    });
    expect(db.deleted).toEqual(["empty"]);
  });

  it("refuses while products use it", async () => {
    await expect(deleteCategory("used")).resolves.toEqual({
      status: "in_use",
      productCount: 2,
    });
    expect(db.deleted).toEqual([]);
  });

  it("refuses when a product was added at the same moment", async () => {
    db.deleteError = "P2003";
    await expect(deleteCategory("empty")).resolves.toMatchObject({
      status: "in_use",
    });
  });

  it("reports an unknown category", async () => {
    await expect(deleteCategory("missing")).resolves.toEqual({
      status: "not_found",
    });
  });
});
