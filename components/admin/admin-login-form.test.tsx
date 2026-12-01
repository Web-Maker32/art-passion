import { Component, type ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { adminLogin } = vi.hoisted(() => ({ adminLogin: vi.fn() }));

vi.mock("@/actions/admin-login", () => ({ adminLogin }));

// next/navigation is deliberately not mocked: these tests need the real
// redirect error and the real unstable_rethrow.
import { AdminLoginForm } from "@/components/admin/admin-login-form";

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
  await screen.findByRole("button", { name: "Sign in" });
}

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

  it("shows the rate-limit message and wait time", async () => {
    adminLogin.mockResolvedValue({
      success: false,
      message: "Too many sign-in attempts. Please wait and try again.",
      retryAfterSeconds: 120,
    });

    await signIn();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many sign-in attempts. Please wait and try again.",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "You can try again in 2 minutes.",
    );
    expect(onBoundaryError).not.toHaveBeenCalled();
  });
});
