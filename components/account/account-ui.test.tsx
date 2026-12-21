import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { logIn, logOut } = vi.hoisted(() => ({ logIn: vi.fn(), logOut: vi.fn() }));

vi.mock("@/actions/customer-auth", () => ({ logIn, logOut }));

import { LoginForm } from "@/components/account/login-form";
import { initialOf } from "@/components/storefront/account-avatar";
import { AccountLink } from "@/components/storefront/account-menu";
import { checkoutPrefillFor } from "@/lib/customer-prefill";

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("AccountLink", () => {
  it("shows the person icon linking to the login page when logged out", () => {
    const { container } = render(<AccountLink account={null} />);
    const link = screen.getByRole("link", { name: "Log in" });
    expect(link).toHaveAttribute("href", "/login");
    expect(container.querySelector("svg.lucide-circle-user-round")).not.toBeNull();
    expect(container.querySelector("[data-slot=account-avatar]")).toBeNull();
  });

  it("shows the customer's initial linking to /account when logged in", () => {
    render(<AccountLink account={{ name: "ayesha khan" }} />);
    const link = screen.getByRole("link", { name: "My account" });
    expect(link).toHaveAttribute("href", "/account");
    expect(link).toHaveTextContent(/^A$/);
    // The initial is decorative; the link's label names it.
    expect(link.querySelector("[data-slot=account-avatar]")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the icon linking to /account while the account is loading", () => {
    render(<AccountLink account={undefined} />);
    expect(screen.getByRole("link", { name: "My account" })).toHaveAttribute("href", "/account");
  });
});

describe("initialOf", () => {
  it("takes the first whole character of the name, upper-cased", () => {
    expect(initialOf("ayesha khan")).toBe("A");
    expect(initialOf("  Zara")).toBe("Z");
    expect(initialOf("élan")).toBe("É");
    expect(initialOf("عائشہ")).toBe("ع");
  });

  it("is empty when there is no letter to show", () => {
    expect(initialOf("")).toBe("");
    expect(initialOf("   ")).toBe("");
    expect(initialOf("🙂 smile")).toBe("");
  });
});

describe("LoginForm", () => {
  it("shows inline errors without calling the server", async () => {
    const user = userEvent.setup();
    render(<LoginForm next="/account" showForgotLink />);

    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(logIn).not.toHaveBeenCalled();
  });

  it("shows and hides the password", async () => {
    const user = userEvent.setup();
    render(<LoginForm next="/account" showForgotLink />);
    const password = screen.getByLabelText("Password");

    expect(password).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
  });

  it("shows the server's message when the login fails", async () => {
    logIn.mockResolvedValue({ success: false, message: "That email and password do not match." });
    const user = userEvent.setup();
    render(<LoginForm next="/checkout" showForgotLink />);

    await user.type(screen.getByLabelText("Email"), "ayesha@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong password");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("That email and password do not match.")).toBeInTheDocument();
    expect(logIn).toHaveBeenCalledWith(
      { email: "ayesha@example.com", password: "wrong password" },
      "/checkout",
    );
  });

  it("links to forgot password", () => {
    render(<LoginForm next="/account" showForgotLink />);
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("hides forgot password while customers cannot be emailed", () => {
    render(<LoginForm next="/account" showForgotLink={false} />);
    expect(screen.queryByRole("link", { name: "Forgot password?" })).not.toBeInTheDocument();
  });
});

describe("checkoutPrefillFor", () => {
  it("fills checkout from saved details and leaves missing ones empty", () => {
    expect(
      checkoutPrefillFor({
        name: "Ayesha Khan",
        email: "ayesha@example.com",
        phone: "+923001234567",
        addressLine1: null,
        city: "Lahore",
        province: null,
        postalCode: null,
      }),
    ).toEqual({
      fullName: "Ayesha Khan",
      mobileNumber: "0300 1234567",
      email: "ayesha@example.com",
      deliveryAddress: "",
      city: "Lahore",
      province: "",
      postalCode: "",
    });
  });
});
