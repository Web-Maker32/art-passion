import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { count, warn } = vi.hoisted(() => ({ count: vi.fn(), warn: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: { customRequest: { count } } }));
vi.mock("@/lib/logger", () => ({
  logger: { warn, error: vi.fn(), info: vi.fn() },
}));

import { Prisma } from "@/generated/prisma/client";
import { countNewCustomRequestsForAdmin } from "@/lib/custom-requests";

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(
    `The table \`public.CustomRequest\` does not exist (customer secret 0300 1234567)`,
    { code, clientVersion: "test" },
  );
}

beforeEach(() => {
  count.mockReset();
  warn.mockReset();
});

describe("countNewCustomRequestsForAdmin", () => {
  it("returns the count of new requests", async () => {
    count.mockResolvedValue(3);
    await expect(countNewCustomRequestsForAdmin()).resolves.toBe(3);
    expect(count).toHaveBeenCalledWith({ where: { status: "NEW" } });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(["P2021", "P2022"])(
    "returns null and logs one fixed message when the schema is missing (%s)",
    async (code) => {
      count.mockRejectedValue(prismaError(code));
      await expect(countNewCustomRequestsForAdmin()).resolves.toBeNull();
      // Only the fixed event name: never the error or its message.
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith("custom_request_count_unavailable");
    },
  );

  it("does not hide other Prisma errors", async () => {
    const error = prismaError("P1001");
    count.mockRejectedValue(error);
    await expect(countNewCustomRequestsForAdmin()).rejects.toBe(error);
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not hide errors that are not Prisma request errors", async () => {
    const error = new Error("connection reset");
    count.mockRejectedValue(error);
    await expect(countNewCustomRequestsForAdmin()).rejects.toBe(error);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("admin layout", () => {
  it("uses the guarded count and shows no badge when it is unavailable", async () => {
    const fs = await import("node:fs");
    const layout = fs.readFileSync("app/admin/(panel)/layout.tsx", "utf8");
    expect(layout).toContain("countNewCustomRequestsForAdmin()");
    expect(layout).toContain("newRequestCount={newRequestCount ?? 0}");
    expect(layout).not.toMatch(/countNewCustomRequests\(\)/);
  });
});
