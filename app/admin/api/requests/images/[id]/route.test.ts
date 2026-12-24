// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { mocks } = vi.hoisted(() => ({
  mocks: {
    authorized: true,
    getImage: vi.fn(),
    readImage: vi.fn(),
    warn: vi.fn(),
  },
}));

vi.mock("@/lib/admin-auth", () => ({
  assertAdmin: vi.fn(async () =>
    mocks.authorized
      ? { authorized: true, userId: "admin-1" }
      : { authorized: false },
  ),
}));
vi.mock("@/lib/custom-requests", () => ({
  getCustomRequestImage: mocks.getImage,
}));
vi.mock("@/lib/storage", () => ({ storage: { readImage: mocks.readImage } }));
vi.mock("@/lib/logger", () => ({ logger: { warn: mocks.warn } }));

import { GET } from "@/app/admin/api/requests/images/[id]/route";

const image = {
  publicId: "art-passion/custom-requests/abc",
  url: "https://res.cloudinary.com/test-cloud/image/authenticated/v1/art-passion/custom-requests/abc.jpg",
};

const get = (query = "") =>
  GET(new Request(`https://shop.test/admin/api/requests/images/img-1${query}`), {
    params: Promise.resolve({ id: "img-1" }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorized = true;
  mocks.getImage.mockResolvedValue(image);
  mocks.readImage.mockImplementation(async () => new Response("jpeg").body);
});

describe("GET /admin/api/requests/images/[id]", () => {
  it("refuses without a session and touches no data", async () => {
    mocks.authorized = false;
    const response = await get();
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.getImage).not.toHaveBeenCalled();
    expect(mocks.readImage).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown photo", async () => {
    mocks.getImage.mockResolvedValue(null);
    const response = await get();
    expect(response.status).toBe(404);
    expect(mocks.getImage).toHaveBeenCalledWith("img-1");
    expect(mocks.readImage).not.toHaveBeenCalled();
  });

  it("answers 502 when storage has no photo to give", async () => {
    mocks.readImage.mockResolvedValue(null);
    expect((await get()).status).toBe(502);
  });

  it("answers 502 without leaking the address when storage throws", async () => {
    mocks.readImage.mockRejectedValue(new Error(`failed: ${image.url}`));
    const response = await get();
    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("The photo could not be opened.");
    expect(mocks.warn).toHaveBeenCalledExactlyOnceWith(
      "custom_request_image_read_failed",
    );
  });

  it("passes the photo on as a private JPEG", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("jpeg");
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "cache-control": "private, no-store",
      "content-type": "image/jpeg",
      "x-content-type-options": "nosniff",
    });
  });

  it.each([
    ["a thumbnail by default", "", 480],
    ["the large photo when asked", "?size=large", 1600],
    ["a thumbnail for any other size", "?size=9000", 480],
  ])("reads %s", async (_name, query, width) => {
    await get(query);
    expect(mocks.readImage).toHaveBeenCalledWith(image, width);
  });
});
