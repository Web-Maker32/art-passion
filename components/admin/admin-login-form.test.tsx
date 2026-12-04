import { Component, type ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { adminLogin } = vi.hoisted(() => ({ adminLogin: vi.fn() }));

vi.mock("@/actions/admin-login", () => ({ adminLogin }));

// next/navigation is deliberately not mocked: these tests need the real
// redirect error and the real unstable_rethrow.
import {
  AdminLoginForm,
  formatCountdown,
  lockoutMessage,
} from "@/components/admin/admin-login-form";

/** The error Next.js rejects a server action call with when it redirects. */
function actionRedirectError(url: string): unknown {
  try {
    redirect(url);
  } catch (error) {
    // Next.js marks it handled because the router is already navigating.
    return Object.assign(error as Error, { handled: true });
  }
}

/** Like Next's RedirectBoundary: catches the error, then remounts the form. */
class TestBoundary extends Component<{
  children: ReactNode;
  onError: (error: unknown) => void;
}> {
  static getDerivedStateFromError() {
    return {};
  }
  state = {};
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.props.children;
  }
}

const onBoundaryError = vi.fn();
let consoleError: ReturnType<typeof vi.spyOn>;

async function signIn() {
  const user = userEvent.setup();
  render(
    <TestBoundary onError={onBoundaryError}>
      <AdminLoginForm />
    </TestBoundary>,
  );
  await user.type(screen.getByLabelText("Email"), "admin@example.com");
  await user.type(screen.getByLabelText("Password"), "example-password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(adminLogin).toHaveBeenCalledTimes(1));
  // Wait until the request has finished (the button may then read
  // "Sign in" or, when locked out, show the countdown).
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Signing in…" })).toBeNull(),
  );
}

const LOCKED = {
  success: false,
  message: "Too many sign-in attempts. Please wait and try again.",
};

beforeEach(() => {
  vi.clearAllMocks();
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  consoleError.mockRestore();
});

describe("AdminLoginForm", () => {
  it("lets a successful sign-in redirect through without an error or a log", async () => {
    const redirectError = actionRedirectError("/admin");
    adminLogin.mockRejectedValue(redirectError);

    await signIn();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalledWith(
      "Admin sign-in failed.",
      expect.anything(),
    );
    // Next.js must receive the original error to finish the redirect.
    await waitFor(() =>
      expect(onBoundaryError).toHaveBeenCalledWith(redirectError),
    );
  });

  it("shows and logs an unexpected failure", async () => {
    const failure = new Error("Network failed");
    adminLogin.mockRejectedValue(failure);

    await signIn();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password.",
    );
    expect(consoleError).toHaveBeenCalledWith("Admin sign-in failed.", failure);
    expect(onBoundaryError).not.toHaveBeenCalled();
  });

  it("shows the message returned for rejected credentials", async () => {
    adminLogin.mockResolvedValue({
      success: false,
      message: "Invalid email or password.",
    });

    await signIn();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password.",
    );
    expect(onBoundaryError).not.toHaveBeenCalled();
  });

  it("shows one merged lockout notice with the wait in minutes", async () => {
    adminLogin.mockResolvedValue({ ...LOCKED, retryAfterSeconds: 120 });

    await signIn();

    const alerts = await screen.findAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent(
      /^Too many sign-in attempts. Try again in 2 minutes.$/,
    );
    // The old second notice is gone.
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(/Please wait and try again/)).toBeNull();
    expect(onBoundaryError).not.toHaveBeenCalled();
  });

  it("disables Sign in during a lockout and shows the countdown on it", async () => {
    adminLogin.mockResolvedValue({ ...LOCKED, retryAfterSeconds: 120 });
    await signIn();

    const button = await screen.findByRole("button", { name: /^Try again in 2:00$/ });
    expect(button).toBeDisabled();

    // Neither clicking nor Enter sends another attempt while locked.
    const user = userEvent.setup();
    await user.click(button);
    await user.type(screen.getByLabelText("Password"), "{Enter}");
    expect(adminLogin).toHaveBeenCalledTimes(1);
  });

  it("counts down and re-enables Sign in when the lockout ends", async () => {
    adminLogin.mockResolvedValue({ ...LOCKED, retryAfterSeconds: 2 });
    await signIn();

    expect(await screen.findByRole("button", { name: "Try again in 0:02" })).toBeDisabled();
    expect(
      await screen.findByRole("button", { name: "Try again in 0:01" }, { timeout: 2500 }),
    ).toBeDisabled();
    const ready = await screen.findByRole("button", { name: "Sign in" }, { timeout: 2500 });
    expect(ready).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
  }, 10_000);
  it("disables the button and shows a spinner while signing in, so it cannot be sent twice", async () => {
    let finish: (value: unknown) => void = () => {};
    adminLogin.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    render(<AdminLoginForm />);
    await user.type(screen.getByLabelText("Email"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "example-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const busy = await screen.findByRole("button", { name: "Signing in…" });
    expect(busy).toBeDisabled();
    await user.click(busy);
    await user.keyboard("{Enter}");
    expect(adminLogin).toHaveBeenCalledTimes(1);

    finish({ success: false, message: "Invalid email or password." });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password.",
    );
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("submits with Enter and has the right autofill and focus settings", async () => {
    adminLogin.mockResolvedValue({ success: false, message: "Invalid email or password." });
    const user = userEvent.setup();
    render(<AdminLoginForm />);
    const email = screen.getByLabelText("Email");
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute("autocomplete", "username");
    expect(email).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    await user.type(email, "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "example-password{Enter}");
    await waitFor(() => expect(adminLogin).toHaveBeenCalledTimes(1));
  });

  it("shows plain-language field errors linked to their fields", async () => {
    const user = userEvent.setup();
    render(<AdminLoginForm />);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const email = screen.getByLabelText("Email");
    await waitFor(() => expect(email).toHaveAttribute("aria-invalid", "true"));
    const describedBy = email.getAttribute("aria-describedby")!;
    expect(document.getElementById(describedBy)).toHaveAttribute("aria-live", "polite");
    expect(adminLogin).not.toHaveBeenCalled();
  });

  it("shows and hides the password", async () => {
    const user = userEvent.setup();
    render(<AdminLoginForm />);
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("styles the too-many-attempts message as a warning, not an error", async () => {
    adminLogin.mockResolvedValue({
      success: false,
      message: "Too many sign-in attempts. Please wait and try again.",
      retryAfterSeconds: 30,
    });
    await signIn();
    expect(await screen.findByRole("alert")).toHaveAttribute("data-tone", "warning");
  });

  it("styles a wrong password as an error", async () => {
    adminLogin.mockResolvedValue({ success: false, message: "Invalid email or password." });
    await signIn();
    expect(await screen.findByRole("alert")).toHaveAttribute("data-tone", "error");
  });

  it("shows no field errors on first load", () => {
    render(<AdminLoginForm />);
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Password")).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    expect(screen.queryByText("Enter your password.")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a field's error after leaving it, and only that field's", async () => {
    const user = userEvent.setup();
    render(<AdminLoginForm />);
    // Email has focus on load; leave it empty.
    await user.tab();
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.queryByText("Enter your password.")).toBeNull();

    // Fixing it clears the message as you type.
    await user.type(screen.getByLabelText("Email"), "admin@example.com");
    await waitFor(() =>
      expect(screen.queryByText("Enter a valid email address.")).toBeNull(),
    );
  });

  it("does not flag the password when Show password is clicked", async () => {
    const user = userEvent.setup();
    render(<AdminLoginForm />);
    await user.click(screen.getByLabelText("Password"));
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(screen.queryByText("Enter your password.")).toBeNull();
  });

  it.each([
    ["empty fields", "", ""],
    ["a missing password", "admin@example.com", ""],
    ["an invalid email", "not-an-email", "example-password"],
    ["a blank email", "   ", "example-password"],
  ])(
    "stops %s in the browser, so no attempt reaches the server",
    async (_case, email, password) => {
      const user = userEvent.setup();
      render(<AdminLoginForm />);
      if (email) await user.type(screen.getByLabelText("Email"), email);
      if (password) await user.type(screen.getByLabelText("Password"), password);
      await user.click(screen.getByRole("button", { name: "Sign in" }));
      await user.keyboard("{Enter}");
      await waitFor(() =>
        expect(
          screen.getByLabelText(email.trim() && email.includes("@") ? "Password" : "Email"),
        ).toHaveAttribute("aria-invalid", "true"),
      );
      expect(adminLogin).not.toHaveBeenCalled();
    },
  );
});

describe("lockout wording", () => {
  it("rounds the wait up to whole minutes", () => {
    expect(lockoutMessage(30)).toBe("Too many sign-in attempts. Try again in 1 minute.");
    expect(lockoutMessage(60)).toBe("Too many sign-in attempts. Try again in 1 minute.");
    expect(lockoutMessage(61)).toBe("Too many sign-in attempts. Try again in 2 minutes.");
    expect(lockoutMessage(900)).toBe("Too many sign-in attempts. Try again in 15 minutes.");
  });

  it("formats the button countdown as m:ss", () => {
    expect(formatCountdown(120)).toBe("2:00");
    expect(formatCountdown(65)).toBe("1:05");
    expect(formatCountdown(9)).toBe("0:09");
  });
});
