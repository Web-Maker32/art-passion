import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { mocks } = vi.hoisted(() => ({
  mocks: {
    authorized: false,
    createCalled: 0,
    renameCalled: 0,
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));

vi.mock("@/lib/admin-auth", () => ({
  assertAdmin: vi.fn(async () =>
    mocks.authorized
      ? { authorized: true, userId: "admin-1" }
      : { authorized: false },
  ),
}));

vi.mock("@/lib/admin-categories", () => ({
  createCategory: vi.fn(async () => {
    mocks.createCalled += 1;
    return { status: "created", id: "c1", message: "Category created." };
  }),
  renameCategory: vi.fn(async () => {
    mocks.renameCalled += 1;
    return { status: "renamed", message: "Category renamed." };
  }),
}));

import { updateTag } from "next/cache";
import { createCategory, renameCategory } from "@/lib/admin-categories";
import { CATALOG_CACHE_TAG } from "@/lib/catalog-cache";
import {
  createAdminCategory,
  renameAdminCategory,
} from "@/actions/admin-categories";

const unauthorized = {
  success: false,
  message: "Your session expired. Please sign in again.",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authorized = false;
  mocks.createCalled = 0;
  mocks.renameCalled = 0;
});

describe("admin category actions reject unauthenticated calls", () => {
  it("createAdminCategory is blocked", async () => {
    const result = await createAdminCategory({ name: "Wall art" });
    expect(result).toEqual(unauthorized);
    expect(mocks.createCalled).toBe(0);
  });

  it("renameAdminCategory is blocked", async () => {
    const result = await renameAdminCategory({ id: "c1", name: "Wall art" });
    expect(result).toEqual(unauthorized);
    expect(mocks.renameCalled).toBe(0);
  });
});

describe("admin category actions allow an authenticated admin", () => {
  it("reaches the create logic once authorized", async () => {
    mocks.authorized = true;
    const result = await createAdminCategory({ name: "Wall art" });
    expect(result.success).toBe(true);
    expect(mocks.createCalled).toBe(1);
  });
});

describe("admin category actions refresh the storefront", () => {
  beforeEach(() => {
    mocks.authorized = true;
  });

  it("expires the catalog tag after adding a category", async () => {
    await createAdminCategory({ name: "Wall art" });
    expect(updateTag).toHaveBeenCalledWith(CATALOG_CACHE_TAG);
  });

  it("expires the catalog tag after renaming a category", async () => {
    await renameAdminCategory({ id: "c1", name: "Wall art" });
    expect(updateTag).toHaveBeenCalledWith(CATALOG_CACHE_TAG);
  });

  it("leaves the cache alone when nothing changed", async () => {
    vi.mocked(createCategory).mockResolvedValueOnce({ status: "name_taken" });
    vi.mocked(renameCategory).mockResolvedValueOnce({ status: "not_found" });

    await createAdminCategory({ name: "Wall art" });
    await renameAdminCategory({ id: "c1", name: "Wall art" });

    expect(updateTag).not.toHaveBeenCalled();
  });
});
