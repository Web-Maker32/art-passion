import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";


import { GoogleSignIn, googleStartHref } from "@/components/account/google-sign-in";

afterEach(cleanup);

describe("GoogleSignIn", () => {
  it("is a plain link that starts Google sign-in, with an 'or' divider", () => {
    render(<GoogleSignIn next="/account" />);
    const link = screen.getByRole("link", { name: "Continue with Google" });
    expect(link.tagName).toBe("A");
    expect(link).toHaveAttribute("href", "/login/google");
    // Theme colours: teal outline and text, a light gold wash on hover.
    expect(link).toHaveClass("border-brand", "text-brand", "hover-fine:hover:bg-gold/15");
    // Google's multicolour "G" is kept as is.
    const paths = [...link.querySelectorAll("svg path")].map((p) => p.getAttribute("fill"));
    expect(paths).toEqual(["#EA4335", "#4285F4", "#FBBC05", "#34A853"]);
    // The divider comes first: the button sits under the form's submit button.
    expect(
      screen.getByText("or").compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("carries the page to return to", () => {
    expect(googleStartHref("/checkout")).toBe("/login/google?next=%2Fcheckout");
    expect(googleStartHref("/account")).toBe("/login/google");
  });
});
