import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));
// Calls without a session are covered in lib/admin-access-audit.test.ts.
vi.mock("@/lib/admin-auth", () => ({
  assertAdmin: vi.fn(async () => ({ authorized: true, userId: "admin-1" })),
}));
vi.mock("@/lib/custom-request-options", () => ({
  createCustomOption: vi.fn(async () => ({ status: "ok" })),
  renameCustomOption: vi.fn(async () => ({ status: "ok" })),
  setCustomOptionHidden: vi.fn(async () => ({ status: "ok" })),
  moveCustomOption: vi.fn(async () => ({ status: "ok" })),
}));

import { revalidatePath } from "next/cache";
import {
  createAdminCustomOption,
  hideAdminCustomOption,
  moveAdminCustomOption,
  renameAdminCustomOption,
} from "@/actions/admin-custom-options";
import {
  createCustomOption,
  moveCustomOption,
  renameCustomOption,
  setCustomOptionHidden,
} from "@/lib/custom-request-options";
import { logger } from "@/lib/logger";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("admin custom option actions", () => {
  it.each([
    [{ kind: "THEME", name: "   " }, "Enter a name."],
    [
      { kind: "THEME", name: "a".repeat(61) },
      "Use at most 60 characters for each name.",
    ],
    [{ kind: "THEME", name: "Eid\nparty" }, "Use plain text only."],
  ])("explains an invalid name without saving (%#)", async (input, message) => {
    await expect(createAdminCustomOption(input)).resolves.toEqual({
      success: false,
      message,
    });
    expect(createCustomOption).not.toHaveBeenCalled();
  });

  it("refuses a list that does not exist", async () => {
    const result = await createAdminCustomOption({ kind: "PRICE", name: "Eid" });
    expect(result.success).toBe(false);
    expect(createCustomOption).not.toHaveBeenCalled();
  });

  it.each([
    ["name_taken", "That name is already in this list. It may be hidden."],
    ["full", "This list is full. It can hold 40 options."],
    ["not_found", "That option could not be found. Refresh the page."],
  ] as const)("explains %s and refreshes nothing", async (status, message) => {
    vi.mocked(createCustomOption).mockResolvedValueOnce({ status });
    await expect(
      createAdminCustomOption({ kind: "THEME", name: "Eid" }),
    ).resolves.toEqual({ success: false, message });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("saves each change and refreshes the admin page and the order form", async () => {
    const results = [
      await createAdminCustomOption({ kind: "THEME", name: "  Eid " }),
      await renameAdminCustomOption({ id: "o1", name: "Birthday" }),
      await hideAdminCustomOption({ id: "o1", hidden: true }),
      await hideAdminCustomOption({ id: "o1", hidden: false }),
      await moveAdminCustomOption({ id: "o1", direction: "up" }),
    ];

    expect(results).toEqual([
      { success: true, message: "Eid added." },
      { success: true, message: "Renamed to Birthday." },
      { success: true, message: "Hidden from customers." },
      { success: true, message: "Customers can choose it again." },
      { success: true, message: "Order saved." },
    ]);
    expect(createCustomOption).toHaveBeenCalledWith("THEME", "Eid");
    expect(renameCustomOption).toHaveBeenCalledWith("o1", "Birthday");
    expect(setCustomOptionHidden).toHaveBeenNthCalledWith(1, "o1", true);
    expect(setCustomOptionHidden).toHaveBeenNthCalledWith(2, "o1", false);
    expect(moveCustomOption).toHaveBeenCalledWith("o1", "up");
    expect(vi.mocked(revalidatePath).mock.calls).toEqual(
      results.flatMap(() => [["/admin/custom-options"], ["/custom-order"]]),
    );
  });

  it("gives a fixed message when the database fails", async () => {
    vi.mocked(createCustomOption).mockRejectedValueOnce(
      new Error("connect failed: postgresql://secret"),
    );
    await expect(
      createAdminCustomOption({ kind: "THEME", name: "Eid" }),
    ).resolves.toEqual({
      success: false,
      message: "The change could not be saved. Please try again.",
    });
    expect(logger.error).toHaveBeenCalledExactlyOnceWith("admin_request_failed");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
