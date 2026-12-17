import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({
  current: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  limit: vi.fn(),
  setCookie: vi.fn(async () => {}),
  destroyCookie: vi.fn(async () => {}),
  delay: vi.fn(async () => {}),
  unlinkOrders: vi.fn((args: unknown) => ({ op: "unlinkOrders", args })),
  deleteResets: vi.fn((args: unknown) => ({ op: "deleteResets", args })),
  deleteCustomer: vi.fn((args: unknown) => ({ op: "deleteCustomer", args })),
  transaction: vi.fn(async (ops: unknown[]) => ops),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    customer: { findUnique: m.findUnique, update: m.update, deleteMany: m.deleteCustomer },
    order: { updateMany: m.unlinkOrders },
    customerPasswordReset: { deleteMany: m.deleteResets },
    $transaction: m.transaction,
  },
}));
vi.mock("@/lib/customer-auth", () => ({
  getCurrentCustomer: m.current,
  hashCustomerPassword: (password: string) => bcrypt.hash(password, 4),
  delay: m.delay,
  customerLoginFailureDelayMs: 600,
}));
vi.mock("@/lib/customer-session", () => ({
  setCustomerSessionCookie: m.setCookie,
  destroyCustomerSessionCookie: m.destroyCookie,
}));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: m.limit }));

import { deleteCustomerAccount, setCustomerPassword } from "@/actions/customer-account";

const allowed = { allowed: true, remaining: 4, resetAtMs: 0, retryAfterSeconds: 0, backend: "memory" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.current.mockResolvedValue({ id: "cust_1", email: "a@gmail.com" });
  m.limit.mockResolvedValue(allowed);
  m.update.mockResolvedValue({ id: "cust_1", sessionVersion: 5 });
});

describe("setCustomerPassword", () => {
  it("lets a Google-only customer set a password without a current one", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: null });

    const result = await setCustomerPassword({ newPassword: "brand new pass" });

    expect(result).toMatchObject({ success: true, message: expect.stringContaining("Password set") });
    const data = m.update.mock.calls[0]?.[0].data;
    expect(await bcrypt.compare("brand new pass", data.passwordHash)).toBe(true);
    expect(data.sessionVersion).toEqual({ increment: 1 });
    // This device stays logged in with the new version.
    expect(m.setCookie).toHaveBeenCalledWith("cust_1", 5);
  });

  it("needs the right current password to change an existing one", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: bcrypt.hashSync("old password", 4) });

    const wrong = await setCustomerPassword({ currentPassword: "guess", newPassword: "brand new pass" });
    expect(wrong).toMatchObject({
      success: false,
      fieldErrors: { currentPassword: "That is not your current password." },
    });
    expect(m.delay).toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();

    const right = await setCustomerPassword({ currentPassword: "old password", newPassword: "brand new pass" });
    expect(right).toMatchObject({ success: true, message: expect.stringContaining("Password changed") });
  });

  it("counts attempts against the customer's login budget", async () => {
    m.limit.mockResolvedValue({ ...allowed, allowed: false, retryAfterSeconds: 300 });
    expect(await setCustomerPassword({ newPassword: "brand new pass" })).toMatchObject({
      success: false,
      retryAfterSeconds: 300,
    });
    expect(m.limit).toHaveBeenCalledWith("customerLogin", { email: "a@gmail.com" });
    expect(m.update).not.toHaveBeenCalled();
  });

  it("refuses a short password and a logged-out visitor", async () => {
    expect(await setCustomerPassword({ newPassword: "short" })).toMatchObject({
      success: false,
      fieldErrors: { newPassword: expect.any(String) },
    });
    m.current.mockResolvedValue(null);
    expect(await setCustomerPassword({ newPassword: "brand new pass" })).toMatchObject({
      success: false,
      loggedOut: true,
    });
    expect(m.update).not.toHaveBeenCalled();
  });
});

describe("deleteCustomerAccount", () => {
  const confirm = "DELETE";

  it("deletes the account, keeps orders unlinked, logs out and redirects", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: bcrypt.hashSync("my password", 4) });

    await expect(deleteCustomerAccount({ confirm, password: "my password" })).rejects.toThrow(
      "REDIRECT:/account-deleted",
    );

    // One transaction: unlink orders (never delete them), drop reset links, delete the account.
    const ops = m.transaction.mock.calls[0]?.[0] as Array<{ op: string }> | undefined;
    expect(ops?.map((op) => op.op)).toEqual([
      "unlinkOrders",
      "deleteResets",
      "deleteCustomer",
    ]);
    expect(m.unlinkOrders).toHaveBeenCalledWith({
      where: { customerId: "cust_1" },
      data: { customerId: null },
    });
    expect(m.deleteResets).toHaveBeenCalledWith({ where: { customerId: "cust_1" } });
    expect(m.deleteCustomer).toHaveBeenCalledWith({ where: { id: "cust_1" } });
    expect(m.destroyCookie).toHaveBeenCalled();
  });

  it("only ever deletes the logged-in customer, whatever the client sends", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: null });
    await expect(
      deleteCustomerAccount({ confirm, password: "", customerId: "someone_else" }),
    ).resolves.toMatchObject({ success: false });
    expect(m.transaction).not.toHaveBeenCalled();

    await expect(deleteCustomerAccount({ confirm })).rejects.toThrow("REDIRECT:");
    expect(m.deleteCustomer).toHaveBeenCalledWith({ where: { id: "cust_1" } });
  });

  it("lets a Google-only customer delete without a password", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: null });

    await expect(deleteCustomerAccount({ confirm })).rejects.toThrow("REDIRECT:/account-deleted");
    expect(m.limit).not.toHaveBeenCalled();
    expect(m.transaction).toHaveBeenCalledTimes(1);
  });

  it("needs the right password when the account has one", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: bcrypt.hashSync("my password", 4) });

    expect(await deleteCustomerAccount({ confirm, password: "guess" })).toMatchObject({
      success: false,
      fieldErrors: { password: "That is not your password." },
    });
    expect(m.delay).toHaveBeenCalled();
    expect(await deleteCustomerAccount({ confirm })).toMatchObject({
      success: false,
      fieldErrors: { password: "Enter your password." },
    });
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.destroyCookie).not.toHaveBeenCalled();
  });

  it("counts password attempts against the login budget", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: bcrypt.hashSync("my password", 4) });
    m.limit.mockResolvedValue({ ...allowed, allowed: false, retryAfterSeconds: 300 });

    expect(await deleteCustomerAccount({ confirm, password: "my password" })).toMatchObject({
      success: false,
      retryAfterSeconds: 300,
    });
    expect(m.limit).toHaveBeenCalledWith("customerLogin", { email: "a@gmail.com" });
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("refuses without the confirmation word or when logged out", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: null });
    expect(await deleteCustomerAccount({ confirm: "delete" })).toMatchObject({ success: false });
    expect(await deleteCustomerAccount({})).toMatchObject({ success: false });

    m.current.mockResolvedValue(null);
    expect(await deleteCustomerAccount({ confirm })).toMatchObject({
      success: false,
      loggedOut: true,
    });
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("keeps the visitor logged in if the delete fails", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: null });
    m.transaction.mockRejectedValueOnce(new Error("db down"));

    expect(await deleteCustomerAccount({ confirm })).toMatchObject({
      success: false,
      message: "Your account could not be deleted. Please try again.",
    });
    expect(m.destroyCookie).not.toHaveBeenCalled();
  });
});
