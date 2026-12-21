import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ WHATSAPP_NUMBER: "03001234567" as string | undefined }));
vi.mock("@/lib/env", () => ({ env }));

import { PasswordHelp } from "@/components/account/password-help";

afterEach(() => {
  cleanup();
  env.WHATSAPP_NUMBER = "03001234567";
});

describe("PasswordHelp", () => {
  it("links to WhatsApp in a new tab and says so to screen readers", () => {
    render(<PasswordHelp />);
    const link = screen.getByRole("link", { name: /Message us on WhatsApp\s*\(opens in a new tab\)/ });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/923001234567\?text=/);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText(/check out as a guest/)).toBeInTheDocument();
  });

  it("can leave out the guest hint", () => {
    render(<PasswordHelp guestHint={false} />);
    expect(screen.queryByText(/check out as a guest/)).not.toBeInTheDocument();
  });

  it("falls back to plain text without a WhatsApp number", () => {
    env.WHATSAPP_NUMBER = undefined;
    render(<PasswordHelp />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/Message us on WhatsApp/)).toBeInTheDocument();
  });
});
