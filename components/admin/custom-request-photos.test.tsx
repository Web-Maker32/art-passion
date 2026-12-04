import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

import { CustomRequestPhotos } from "@/components/admin/custom-request-photos";

const photos = [0, 1, 2].map((position) => ({
  id: `img-${position}`,
  position,
  url: `https://res.cloudinary.com/test-cloud/image/upload/art-passion/custom-requests/p${position}.jpg`,
}));

afterEach(() => {
  cleanup();
});

describe("CustomRequestPhotos", () => {
  it("says so when there are no photos", () => {
    render(<CustomRequestPhotos photos={[]} reference="CR-2026-ABCDEF" />);
    expect(
      screen.getByText("The customer did not send any photos."),
    ).toBeInTheDocument();
  });

  it("opens a large view and steps through the photos", async () => {
    render(<CustomRequestPhotos photos={photos} reference="CR-2026-ABCDEF" />);
    fireEvent.click(screen.getByRole("button", { name: "Open photo 2 of 3" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Photo 2 of 3");
    expect(
      screen.getByRole("img", { name: "Customer photo 2 for CR-2026-ABCDEF" }),
    ).toHaveAttribute("src", photos[1].url);

    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Photo 3 of 3");
    expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Previous/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Photo 2 of 3");
  });
});
