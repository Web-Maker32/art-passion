import { existsSync } from "node:fs";
import path from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { currentCustomerMock, redirectMock, tokenUsableMock } = vi.hoisted(() => ({
  currentCustomerMock: vi.fn(),
  tokenUsableMock: vi.fn(),
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/customer-auth", () => ({
  getCurrentCustomer: currentCustomerMock,
  safeNextPath: (value: unknown) =>
    typeof value === "string" && value.startsWith("/") ? value : "/account",
}));
vi.mock("@/lib/customer-google", () => ({
  googleErrorMessage: () => null,
  isGoogleLoginEnabled: () => true,
}));
vi.mock("@/lib/customer-password-reset", () => ({
  isPasswordResetTokenUsable: tokenUsableMock,
}));
vi.mock("@/components/account/login-form", () => ({
  LoginForm: ({ next }: { next: string }) => <form data-next={next} />,
}));
vi.mock("@/components/account/signup-form", () => ({
  SignUpForm: ({ next }: { next: string }) => <form data-next={next} />,
}));
vi.mock("@/components/account/reset-password-form", () => ({
  ResetPasswordForm: () => <form data-form="reset" />,
}));
vi.mock("@/components/account/google-sign-in", () => ({
  GoogleSignIn: ({ next }: { next: string }) => <a href={`/login/google?next=${next}`}>Google</a>,
}));

import LoginPage from "@/app/(shop)/login/page";
import ResetPasswordPage from "@/app/(shop)/reset-password/page";
import SignUpPage from "@/app/(shop)/signup/page";

type SuspenseProps = { fallback: ReactNode; children: ReactElement };
type AsyncComponent = (props: unknown) => Promise<ReactNode>;

/** The page's Suspense element: its static fallback and resolved content. */
async function renderBoth(page: ReactNode) {
  expect(isValidElement(page)).toBe(true);
  const { fallback, children } = (page as ReactElement<SuspenseProps>).props;
  const resolved = await (children.type as AsyncComponent)(children.props);
  const fallbackView = render(<>{fallback}</>).container;
  const resolvedView = render(<>{resolved}</>).container;
  return { fallbackView, resolvedView };
}

beforeEach(() => {
  currentCustomerMock.mockReset().mockResolvedValue(null);
  tokenUsableMock.mockReset().mockResolvedValue(true);
  redirectMock.mockClear();
});

describe("auth pages put their card in the first HTML (no layout shift)", () => {
  it("login: the static fallback is the same card as the final page", async () => {
    const { fallbackView, resolvedView } = await renderBoth(
      LoginPage({ searchParams: Promise.resolve({}) }),
    );
    const placeholder = fallbackView.querySelector("[inert]");
    expect(placeholder?.querySelector("section h1")?.textContent).toBe("Welcome back");
    expect(placeholder?.innerHTML).toBe(resolvedView.innerHTML);
  });

  it("signup: the static fallback is the same card as the final page", async () => {
    const { fallbackView, resolvedView } = await renderBoth(
      SignUpPage({ searchParams: Promise.resolve({}) }),
    );
    const placeholder = fallbackView.querySelector("[inert]");
    expect(placeholder?.querySelector("section h1")?.textContent).toBe(
      "Create your account",
    );
    expect(placeholder?.innerHTML).toBe(resolvedView.innerHTML);
  });

  it("reset password: the fallback shows the form card used by working links", async () => {
    const token = "a".repeat(64);
    const { fallbackView, resolvedView } = await renderBoth(
      ResetPasswordPage({ searchParams: Promise.resolve({ token }) }),
    );
    expect(fallbackView.querySelector("[inert] section form")).not.toBeNull();
    expect(resolvedView.querySelector("section form")).not.toBeNull();
  });

  it("login still redirects a logged-in customer from the streamed part", async () => {
    currentCustomerMock.mockResolvedValue({ id: "c1" });
    const page = LoginPage({ searchParams: Promise.resolve({ next: "/cart" }) });
    const { children } = (page as ReactElement<SuspenseProps>).props;
    await expect((children.type as AsyncComponent)(children.props)).rejects.toThrow(
      "NEXT_REDIRECT /cart",
    );
  });

  it("has no loading boundary above the storefront layout or the home page", () => {
    // A boundary there streams the header, gold bar and page as hidden HTML
    // that is swapped in after a skeleton has painted (CLS on every page).
    for (const file of ["app/loading.tsx", "app/(shop)/loading.tsx"]) {
      expect(existsSync(path.join(process.cwd(), file)), file).toBe(false);
    }
  });
});
