import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { db, sessionMock } = vi.hoisted(() => ({
  db: {
    customer: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
  },
  sessionMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/customer-session", () => ({ readCustomerSession: sessionMock }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

import { Prisma } from "@/generated/prisma/client";
import {
  bumpCustomerSessionVersion,
  createCustomer,
  getCurrentCustomer,
  getCustomerLoginMethods,
  requireCustomer,
  safeNextPath,
  verifyCustomerCredentials,
} from "@/lib/customer-auth";

const profile = {
  id: "cust_1",
  name: "Ayesha Khan",
  email: "ayesha@example.com",
  phone: "+923001234567",
  addressLine1: "House 12",
  city: "Islamabad",
  province: "ICT",
  postalCode: null,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/checkout")).toBe("/checkout");
    expect(safeNextPath("/account?tab=details")).toBe("/account?tab=details");
  });

  it("refuses other sites, admin and auth pages", () => {
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "/admin",
      "/admin/orders",
      "/login",
      "/signup?next=/cart",
      undefined,
      42,
    ]) {
      expect(safeNextPath(value)).toBe("/account");
    }
  });

  it("refuses control characters that browsers strip into //evil.com", () => {
    for (const value of ["/\t/evil.example", "/\n/evil.example", "/\r//evil.example", "/\u0000x", "/\u007f/x"]) {
      expect(safeNextPath(value)).toBe("/account");
    }
  });

  it("refuses dot segments that resolve to admin or auth pages", () => {
    for (const value of ["/./admin", "/foo/../login", "/products/../../signup?x=1", "/%2e/admin"]) {
      expect(safeNextPath(value)).toBe("/account");
    }
  });

  it("keeps encoded same-site paths", () => {
    expect(safeNextPath("/products?q=felt%20book")).toBe("/products?q=felt%20book");
  });
});

describe("getCurrentCustomer", () => {
  it("returns null without a session cookie and does not query", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await getCurrentCustomer()).toBeNull();
    expect(db.customer.findUnique).not.toHaveBeenCalled();
  });

  it("returns null when the session version is old (logged out or password changed)", async () => {
    sessionMock.mockResolvedValue({ customerId: "cust_1", sessionVersion: 1, expiresAt: 0 });
    db.customer.findUnique.mockResolvedValue({ ...profile, sessionVersion: 2 });
    expect(await getCurrentCustomer()).toBeNull();
  });

  it("returns the profile without the password hash or session version", async () => {
    sessionMock.mockResolvedValue({ customerId: "cust_1", sessionVersion: 2, expiresAt: 0 });
    db.customer.findUnique.mockResolvedValue({ ...profile, sessionVersion: 2 });
    const customer = await getCurrentCustomer();
    expect(customer).toEqual(profile);
    expect(db.customer.findUnique.mock.calls[0]?.[0].select).not.toHaveProperty("passwordHash");
  });
});

describe("requireCustomer", () => {
  it("sends logged-out visitors to /login with a safe return path", async () => {
    sessionMock.mockResolvedValue(null);
    await expect(requireCustomer("/account/orders/AP-2026-0001")).rejects.toThrow(
      "REDIRECT:/login?next=%2Faccount%2Forders%2FAP-2026-0001",
    );
  });
});

describe("verifyCustomerCredentials", () => {
  it("accepts the right password and refuses a wrong one", async () => {
    const passwordHash = bcrypt.hashSync("correct horse", 4);
    db.customer.findUnique.mockResolvedValue({ id: "cust_1", passwordHash, sessionVersion: 3 });

    expect(
      await verifyCustomerCredentials({ email: "a@example.com", password: "correct horse" }),
    ).toEqual({ customerId: "cust_1", sessionVersion: 3 });
    expect(
      await verifyCustomerCredentials({ email: "a@example.com", password: "wrong" }),
    ).toBeNull();
  });

  it("still runs a bcrypt check for unknown emails", async () => {
    db.customer.findUnique.mockResolvedValue(null);
    const compare = vi.spyOn(bcrypt, "compare");
    expect(
      await verifyCustomerCredentials({ email: "nobody@example.com", password: "anything" }),
    ).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
  });

  it("refuses a password login for a Google-only account, with the same work", async () => {
    db.customer.findUnique.mockResolvedValue({ id: "cust_g", passwordHash: null, sessionVersion: 0 });
    const compare = vi.spyOn(bcrypt, "compare");
    expect(
      await verifyCustomerCredentials({ email: "g@example.com", password: "anything" }),
    ).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
  });
});

describe("getCustomerLoginMethods", () => {
  it("says whether the customer has a password and a linked Google account", async () => {
    db.customer.findUnique.mockResolvedValueOnce({ passwordHash: null, googleSub: "g-1" });
    expect(await getCustomerLoginMethods("cust_g")).toEqual({ hasPassword: false, google: true });
    db.customer.findUnique.mockResolvedValueOnce({ passwordHash: "$2a$hash", googleSub: null });
    expect(await getCustomerLoginMethods("cust_p")).toEqual({ hasPassword: true, google: false });
  });
});

describe("createCustomer", () => {
  it("stores a bcrypt hash, never the password", async () => {
    db.customer.create.mockResolvedValue({ id: "cust_1", sessionVersion: 0 });
    await createCustomer({ name: "Ayesha", email: "a@example.com", password: "long enough" });

    const data = db.customer.create.mock.calls[0]?.[0].data;
    expect(data).not.toHaveProperty("password");
    expect(data.passwordHash).not.toBe("long enough");
    expect(bcrypt.compareSync("long enough", data.passwordHash)).toBe(true);
  });

  it("reports an email that already has an account", async () => {
    db.customer.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    expect(
      await createCustomer({ name: "Ayesha", email: "a@example.com", password: "long enough" }),
    ).toEqual({ status: "exists" });
  });
});

describe("bumpCustomerSessionVersion", () => {
  it("ends every login for the customer and does not fail if the account is gone", async () => {
    await expect(bumpCustomerSessionVersion("cust_gone")).resolves.toBeUndefined();
    expect(db.customer.updateMany).toHaveBeenCalledWith({
      where: { id: "cust_gone" },
      data: { sessionVersion: { increment: 1 } },
    });
  });
});
