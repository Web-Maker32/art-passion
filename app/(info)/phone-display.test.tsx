import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ContactPage from "@/app/(info)/contact/page";
import PaymentInfoPage from "@/app/(info)/payment-info/page";

// Fictional numbers come from vitest.setup.ts.
describe("phone numbers on the info pages", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the local WhatsApp number on contact but links internationally", () => {
    render(<ContactPage />);

    // The accessible name must include the number that is visible.
    const link = screen.getByRole("link", { name: /whatsapp.*0300 1234567/i });
    expect(link.getAttribute("href")).toContain(
      "https://wa.me/923001234567?text=",
    );
    expect(document.body).not.toHaveTextContent("+92");
  });

  it("shows the local Easypaisa number on payment info", () => {
    render(<PaymentInfoPage />);

    expect(screen.getByText("0300 0000000")).toBeInTheDocument();
    expect(
      screen
        .getByRole("link", { name: /send payment details on whatsapp/i })
        .getAttribute("href"),
    ).toContain("https://wa.me/923001234567?text=");
  });
});
