import { expect, it } from "vitest";
import { photoAccess, toPrivatePhotoUrl } from "@/lib/photo-access";

const publicUrl =
  "https://res.cloudinary.com/test-cloud/image/upload/v1/art-passion/custom-requests/a.jpg";
const privateUrl =
  "https://res.cloudinary.com/test-cloud/image/authenticated/v1/art-passion/custom-requests/a.jpg";

it("reads from the address whether a photo is public or private", () => {
  expect(photoAccess(publicUrl)).toBe("upload");
  expect(photoAccess(privateUrl)).toBe("authenticated");
});

it("turns a public address into the private one, and only once", () => {
  expect(toPrivatePhotoUrl(publicUrl)).toBe(privateUrl);
  expect(toPrivatePhotoUrl(privateUrl)).toBe(privateUrl);
});
