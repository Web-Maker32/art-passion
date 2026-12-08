import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { submitMock, uploadMock, prepareMock } = vi.hoisted(() => ({
  submitMock: vi.fn(),
  uploadMock: vi.fn(),
  prepareMock: vi.fn(async (file: File) => file),
}));
vi.mock("@/actions/custom-request", () => ({
  submitCustomRequest: submitMock,
}));
vi.mock("@/lib/custom-request-photo-upload", () => ({
  uploadCustomRequestPhoto: uploadMock,
  preparePhoto: prepareMock,
}));

import { CustomOrderForm } from "@/components/storefront/custom-order-form";

const KEY = "4b0f1a4e-2a71-4a4e-9a35-8f0f6f7f1c11";

function renderForm(whatsappNumber = "03001234567") {
  return render(
    <CustomOrderForm giftWrapFee={100} idempotencyKey={KEY} whatsappNumber={whatsappNumber} />,
  );
}

// Sets each value in one change event, like pasting, instead of typing it
// character by character. Validation runs on the same final values.
function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label, { exact: false }), {
      target: { value },
    });
  }
}

const required = {
  "Name": "Ayesha Khan",
  "Mobile number": "0300 1234567",
  "Item idea": "Felt name banner",
};

function photo(name: string, size = 1000, type = "image/jpeg"): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

function choosePhotos(files: File[]) {
  fireEvent.change(screen.getByLabelText("Add photos", { exact: false }), {
    target: { files },
  });
}

beforeEach(() => {
  submitMock.mockReset();
  uploadMock.mockReset();
  prepareMock.mockClear();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:preview-${(n += 1)}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
});

describe("CustomOrderForm", () => {
  it("posts instead of using GET, so details never land in the page URL", () => {
    const { container } = renderForm();
    expect(container.querySelector("form")).toHaveAttribute("method", "post");
  });

  it("saves through the server action and shows the reference", async () => {
    submitMock.mockResolvedValue({ success: true, reference: "CR-2026-ABCDEF" });
    renderForm();
    fill({ ...required, "Email address": "ayesha@example.test" });

    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("CR-2026-ABCDEF")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "does not confirm an order or a price",
    );
    expect(submitMock).toHaveBeenCalledTimes(1);
    expect(submitMock.mock.calls[0][0]).toMatchObject({
      customerName: "Ayesha Khan",
      customerPhone: "0300 1234567",
      quantity: "1",
      idempotencyKey: KEY,
      honeypot: "",
    });
  });

  it("shows server field errors and keeps the form", async () => {
    submitMock.mockResolvedValue({
      success: false,
      message: "Check the highlighted fields and try again.",
      fieldErrors: { itemIdea: "Tell us what you would like made." },
    });
    renderForm();
    fill(required);

    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Check the highlighted fields",
    );
    expect(
      screen.getByText("Tell us what you would like made."),
    ).toBeInTheDocument();
  });

  it("does not submit when required fields are empty", async () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(submitMock).not.toHaveBeenCalled();
  });

  it("opens WhatsApp without calling the server or including phone and email", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderForm();
    fill({ ...required, "Email address": "ayesha@example.test" });

    fireEvent.click(screen.getByRole("button", { name: "Send on WhatsApp" }));

    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    const href = open.mock.calls[0][0] as string;
    expect(href).toMatch(/^https:\/\/wa\.me\/923001234567\?text=/);
    const message = decodeURIComponent(href.split("?text=")[1]);
    expect(message).toContain("Felt name banner");
    expect(message).not.toContain("ayesha@example.test");
    expect(message).not.toContain("0300 1234567");
    expect(submitMock).not.toHaveBeenCalled();

    expect(
      screen.getByText("Press Send in WhatsApp to send your message."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute(
      "href",
      href,
    );
    open.mockRestore();
  });

  it("does not need a phone number for WhatsApp, but still checks the rest", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderForm();
    fill({ Name: "Ayesha Khan" });

    fireEvent.click(screen.getByRole("button", { name: "Send on WhatsApp" }));

    expect(
      await screen.findByText("Tell us what you would like made."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Pakistani mobile/)).toBeNull();
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("tells WhatsApp users to attach their photo there", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderForm();
    fill(required);
    fireEvent.click(screen.getByRole("button", { name: "Send on WhatsApp" }));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    const message = decodeURIComponent(
      (open.mock.calls[0][0] as string).split("?text=")[1],
    );
    expect(message).toContain("Attach your photo in WhatsApp before sending.");
    open.mockRestore();
  });

  it("previews chosen photos, labels them and lets each be removed", () => {
    renderForm();
    expect(
      screen.getByText(/Don't upload photos of people or private documents./),
    ).toBeInTheDocument();
    choosePhotos([photo("a.jpg"), photo("b.png", 2000, "image/png")]);

    expect(screen.getByRole("img", { name: "Photo 1 of 2" })).toHaveAttribute(
      "src",
      "blob:preview-1",
    );
    expect(screen.getByRole("img", { name: "Photo 2 of 2" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove photo 1" }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
    expect(screen.getByRole("img", { name: "Photo 1 of 1" })).toHaveAttribute(
      "src",
      "blob:preview-2",
    );
  });

  it("explains a wrong type or a photo over 5 MB, and stops at 3", () => {
    renderForm();
    choosePhotos([photo("big.jpg", 5_000_001)]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "big.jpg: Each photo must be 5 MB or smaller.",
    );
    choosePhotos([photo("anim.gif", 10, "image/gif")]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a JPEG, PNG or WebP photo.",
    );

    choosePhotos([photo("1.jpg"), photo("2.jpg"), photo("3.jpg"), photo("4.jpg")]);
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You can add up to 3 photos.",
    );
    // The picker goes away once 3 photos are chosen.
    expect(screen.queryByLabelText("Add another photo", { exact: false })).toBeNull();
  });

  it("uploads photos one by one after the request is saved", async () => {
    submitMock.mockResolvedValue({
      success: true,
      reference: "CR-2026-ABCDEF",
      uploadToken: "token-1",
    });
    uploadMock.mockResolvedValue({ success: true, position: 0 });
    renderForm();
    fill(required);
    choosePhotos([photo("a.jpg"), photo("b.jpg", 4_500_000)]);

    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("CR-2026-ABCDEF")).toBeInTheDocument();
    expect(submitMock.mock.calls[0][1]).toBe(2);
    expect(prepareMock).toHaveBeenCalledTimes(2);
    expect(uploadMock.mock.calls.map((call) => call[0].position)).toEqual([0, 1]);
    expect(uploadMock.mock.calls[0][0].token).toBe("token-1");
    expect(
      screen.getByText("All 2 photos were sent with the request."),
    ).toBeInTheDocument();
  });

  it("keeps the request and names the photo that did not upload", async () => {
    submitMock.mockResolvedValue({
      success: true,
      reference: "CR-2026-ABCDEF",
      uploadToken: "token-1",
    });
    uploadMock
      .mockResolvedValueOnce({ success: true, position: 0 })
      .mockResolvedValueOnce({
        success: false,
        code: "upload_failed",
        message: "The photo could not be uploaded.",
      });
    renderForm();
    fill(required);
    choosePhotos([photo("a.jpg"), photo("b.jpg")]);

    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("CR-2026-ABCDEF")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your request is saved, but photo 2 did not upload.",
    );
  });

  it("hides the WhatsApp option when no shop number is configured", () => {
    render(<CustomOrderForm giftWrapFee={100} idempotencyKey={KEY} />);
    expect(
      screen.queryByRole("button", { name: "Send on WhatsApp" }),
    ).toBeNull();
  });
});

describe("gift wrapping on the custom order form", () => {
  it("offers gift wrapping with the fee and says nothing is charged now", () => {
    renderForm();
    const box = screen.getByRole("checkbox", { name: /Gift wrapping \(Rs\s100\)/ });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(
      "Added to the price we agree with you. Nothing is charged now.",
    );
    expect(screen.getByLabelText(/Gift message/)).toHaveAttribute("maxlength", "200");
  });

  it("sends the gift choice and message with the request", async () => {
    submitMock.mockResolvedValue({ success: true, reference: "CR-2026-ABCDEF" });
    renderForm();
    fill(required);
    fireEvent.click(screen.getByRole("checkbox", { name: /Gift wrapping/ }));
    fill({ "Gift message": "Love from Ammi" });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("CR-2026-ABCDEF")).toBeInTheDocument();
    expect(submitMock.mock.calls[0][0]).toMatchObject({
      giftWrap: true,
      giftNote: "Love from Ammi",
    });
  });

  it("sends no gift wrapping when the box is left unticked", async () => {
    submitMock.mockResolvedValue({ success: true, reference: "CR-2026-ABCDEF" });
    renderForm();
    fill(required);
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    await screen.findByText("CR-2026-ABCDEF");
    expect(submitMock.mock.calls[0][0]).toMatchObject({ giftWrap: false, giftNote: "" });
  });

  it("includes gift wrapping in the WhatsApp message", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderForm();
    fill(required);
    fireEvent.click(screen.getByRole("checkbox", { name: /Gift wrapping/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send on WhatsApp" }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    const message = decodeURIComponent(
      (open.mock.calls[0][0] as string).split("?text=")[1],
    );
    expect(message).toMatch(/Gift wrapping: Yes, please \(Rs\s100\)/);
    expect(submitMock).not.toHaveBeenCalled();
    open.mockRestore();
  });
});
