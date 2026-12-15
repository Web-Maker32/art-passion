import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { logIn, logOut } = vi.hoisted(() => ({ logIn: vi.fn(), logOut: vi.fn() }));

vi.mock("@/actions/customer-auth", () => ({ logIn, logOut }));

import { LoginForm } from "@/components/account/login-form";
import { AccountMenu } from "@/components/storefront/account-menu";
import { checkoutPrefillFor } from "@/lib/customer-prefill";

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("AccountMenu", () => {
  it("links to the login page when logged out", () => {
    render(<AccountMenu account={null} />);
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("opens a menu with My account, Orders and Log out when logged in", async () => {
    const user = userEvent.setup();
    render(<AccountMenu account={{ name: "Ayesha Khan" }} />);

    await user.click(screen.getByRole("button", { name: "Account menu" }));

    expect(await screen.findByText("Ayesha")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "My account" })).toHaveAttribute(
      "href",
      "/account?tab=details",
    );
    expect(screen.getByRole("menuitem", { name: "Orders" })).toHaveAttribute("href", "/account");

    await user.click(screen.getByRole("menuitem", { name: "Log out" }));
    await waitFor(() => expect(logOut).toHaveBeenCalledTimes(1));
  });

  it("offers Go to admin only when the server says so", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<AccountMenu account={{ name: "Ayesha Khan" }} />);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await screen.findByText("Ayesha");
    expect(screen.queryByRole("menuitem", { name: "Go to admin" })).not.toBeInTheDocument();
    unmount();

    render(<AccountMenu account={{ name: "Owner", showAdminLink: true }} />);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(await screen.findByRole("menuitem", { name: "Go to admin" })).toHaveAttribute(
      "href",
      "/admin",
    );
  });
});

describe("LoginForm", () => {
  it("shows inline errors without calling the server", async () => {
    const user = userEvent.setup();
    render(<LoginForm next="/account" />);

    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(logIn).not.toHaveBeenCalled();
  });

  it("shows and hides the password", async () => {
    const user = userEvent.setup();
    render(<LoginForm next="/account" />);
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
    render(<LoginForm next="/checkout" />);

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
    render(<LoginForm next="/account" />);
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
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
