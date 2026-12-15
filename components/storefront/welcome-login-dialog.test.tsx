import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { pathnameMock } = vi.hoisted(() => ({ pathnameMock: vi.fn(() => "/") }));
vi.mock("next/navigation", () => ({ usePathname: pathnameMock }));

import {
  isQuietPath,
  WELCOME_DELAY_MS,
  WELCOME_SNOOZE_MS,
  WELCOME_STORAGE_KEY,
  WelcomeLoginDialog,
} from "@/components/storefront/welcome-login-dialog";

const NOW = new Date("2026-12-09T12:00:00Z").getTime();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(NOW);
  pathnameMock.mockReturnValue("/");
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function waitForPopup() {
  act(() => {
    vi.advanceTimersByTime(WELCOME_DELAY_MS);
  });
}

function popup() {
  return screen.queryByRole("dialog", { name: "Welcome to Art Passion" });
}

describe("WelcomeLoginDialog", () => {
  it("opens 2 seconds after a logged-out visitor lands", () => {
    render(<WelcomeLoginDialog loggedOut />);
    act(() => {
      vi.advanceTimersByTime(WELCOME_DELAY_MS - 1);
    });
    expect(popup()).not.toBeInTheDocument();

    waitForPopup();
    expect(popup()).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("button", { name: "Continue as guest" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("brings the visitor back to the page they were on", () => {
    pathnameMock.mockReturnValue("/products/felt-rose-kit");
    render(<WelcomeLoginDialog loggedOut />);
    waitForPopup();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login?next=%2Fproducts%2Ffelt-rose-kit",
    );
  });

  it.each(["Continue as guest", "Close"])(
    "'%s' closes it and hides it for 7 days",
    (name) => {
      const { unmount } = render(<WelcomeLoginDialog loggedOut />);
      waitForPopup();
      fireEvent.click(screen.getByRole("button", { name }));

      expect(window.localStorage.getItem(WELCOME_STORAGE_KEY)).toBe(
        String(NOW + WELCOME_DELAY_MS + WELCOME_SNOOZE_MS),
      );
      unmount();

      // Six days later: still hidden.
      vi.setSystemTime(NOW + WELCOME_SNOOZE_MS - 24 * 60 * 60 * 1000);
      const again = render(<WelcomeLoginDialog loggedOut />);
      waitForPopup();
      expect(popup()).not.toBeInTheDocument();
      again.unmount();

      // After 7 days it can show again.
      vi.setSystemTime(NOW + WELCOME_SNOOZE_MS + 1);
      render(<WelcomeLoginDialog loggedOut />);
      waitForPopup();
      expect(popup()).toBeInTheDocument();
    },
  );

  it("offers Google only when it is set up, coming back to the same page", () => {
    pathnameMock.mockReturnValue("/products/felt-rose-kit");
    const { unmount } = render(<WelcomeLoginDialog loggedOut />);
    waitForPopup();
    expect(screen.queryByRole("link", { name: "Continue with Google" })).not.toBeInTheDocument();
    unmount();

    render(<WelcomeLoginDialog googleEnabled loggedOut />);
    waitForPopup();
    const google = screen.getByRole("link", { name: "Continue with Google" });
    expect(google).toHaveAttribute("href", "/login/google?next=%2Fproducts%2Ffelt-rose-kit");
    fireEvent.click(google);
    expect(window.localStorage.getItem(WELCOME_STORAGE_KEY)).not.toBeNull();
  });

  it("never shows to logged-in customers", () => {
    render(<WelcomeLoginDialog loggedOut={false} />);
    waitForPopup();
    expect(popup()).not.toBeInTheDocument();
  });

  it.each([
    "/admin",
    "/admin/orders",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/checkout",
    "/order/AP-2026-0001",
    "/account",
  ])("stays away from %s", (path) => {
    pathnameMock.mockReturnValue(path);
    render(<WelcomeLoginDialog loggedOut />);
    waitForPopup();
    expect(popup()).not.toBeInTheDocument();
  });

  it("does not treat lookalike paths as quiet", () => {
    expect(isQuietPath("/products")).toBe(false);
    expect(isQuietPath("/login-help")).toBe(false);
    expect(isQuietPath("/login/google")).toBe(true);
  });

  it("stays hidden when storage is blocked", () => {
    const getItem = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    render(<WelcomeLoginDialog loggedOut />);
    waitForPopup();
    expect(popup()).not.toBeInTheDocument();
    getItem.mockRestore();
  });
});
