import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  authorized: false,
  setStatus: vi.fn(async () => true),
  remove: vi.fn(async (): Promise<string> => "deleted"),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin-auth", () => ({
  assertAdmin: vi.fn(async () =>
    mocks.authorized
      ? { authorized: true, userId: "admin-1" }
      : { authorized: false },
  ),
}));
vi.mock("@/lib/custom-requests", async () => ({
  CUSTOM_REQUEST_STATUSES: [
    "NEW",
    "CONTACTED",
    "ACCEPTED",
    "DECLINED",
    "COMPLETED",
  ],
  setCustomRequestStatus: mocks.setStatus,
  deleteCustomRequest: mocks.remove,
}));

import {
  deleteAdminCustomRequest,
  updateCustomRequestStatus,
} from "@/actions/admin-custom-requests";

const unauthorized = {
  success: false,
  message: "Your session expired. Please sign in again.",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authorized = false;
  mocks.setStatus.mockResolvedValue(true);
  mocks.remove.mockResolvedValue("deleted");
});

describe("admin custom request actions reject unauthenticated calls", () => {
  it("updateCustomRequestStatus is blocked", async () => {
    await expect(
      updateCustomRequestStatus({ id: "r1", status: "CONTACTED" }),
    ).resolves.toEqual(unauthorized);
    expect(mocks.setStatus).not.toHaveBeenCalled();
  });

  it("deleteAdminCustomRequest is blocked", async () => {
    await expect(
      deleteAdminCustomRequest({ id: "r1", confirmReference: "CR-2026-ABCDEF" }),
    ).resolves.toEqual(unauthorized);
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});

describe("admin custom request actions for a signed-in admin", () => {
  beforeEach(() => {
    mocks.authorized = true;
  });

  it("changes the status", async () => {
    const result = await updateCustomRequestStatus({
      id: "r1",
      status: "ACCEPTED",
    });
    expect(result).toEqual({ success: true, message: "Status updated." });
    expect(mocks.setStatus).toHaveBeenCalledWith("r1", "ACCEPTED");
  });

  it("rejects an unknown status", async () => {
    const result = await updateCustomRequestStatus({ id: "r1", status: "PAID" });
    expect(result.success).toBe(false);
    expect(mocks.setStatus).not.toHaveBeenCalled();
  });

  it("deletes only with a typed reference and passes it to the store", async () => {
    const result = await deleteAdminCustomRequest({
      id: "r1",
      confirmReference: "CR-2026-ABCDEF",
    });
    expect(result).toEqual({ success: true, message: "Request deleted." });
    expect(mocks.remove).toHaveBeenCalledWith("r1", "CR-2026-ABCDEF");
  });

  it("refuses to delete without a reference", async () => {
    const result = await deleteAdminCustomRequest({
      id: "r1",
      confirmReference: "",
    });
    expect(result.success).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("reports when the reference did not match", async () => {
    mocks.remove.mockResolvedValue("not_found");
    const result = await deleteAdminCustomRequest({
      id: "r1",
      confirmReference: "CR-2026-WRONG1",
    });
    expect(result).toMatchObject({ success: false });
  });

  it("keeps the request and says so when the photos could not be deleted", async () => {
    mocks.remove.mockResolvedValue("storage_failed");
    const result = await deleteAdminCustomRequest({
      id: "r1",
      confirmReference: "CR-2026-ABCDEF",
    });
    expect(result).toEqual({
      success: false,
      message:
        "The photos could not be deleted from Cloudinary, so the request was kept. Try again in a few minutes.",
    });
  });
});
