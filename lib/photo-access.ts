/**
 * How a stored photo can be opened. "upload" is Cloudinary's public type:
 * anyone with the address can open it. "authenticated" needs a link signed by
 * the server. The address saved with each photo says which one it is.
 */
export type PhotoAccess = "upload" | "authenticated";

export function photoAccess(url: string): PhotoAccess {
  return url.includes("/image/authenticated/") ? "authenticated" : "upload";
}

/** The saved address of a public photo after it has been made private. */
export function toPrivatePhotoUrl(url: string): string {
  return url.replace("/image/upload/", "/image/authenticated/");
}
