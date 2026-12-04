import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { signedIn } = vi.hoisted(() => ({ signedIn: { value: false } }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  resolveAdminUserId: vi.fn(async () => (signedIn.value ? "admin-1" : null)),
}));
vi.mock("@/actions/admin-login", () => ({ adminLogin: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
}));

import AdminLoginPage, { metadata } from "@/app/admin/login/page";

afterEach(() => {
  cleanup();
  signedIn.value = false;
});

describe("admin sign-in page", () => {
  it("has its own title and is never indexed", () => {
    expect(metadata.title).toEqual({ absolute: "Admin sign in · Art Passion" });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("shows the brand, heading, way back to the store and usage note", async () => {
    render(await AdminLoginPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Admin sign in" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Art Passion")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to store" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByText("Authorised use only")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("sends a signed-in owner straight to the dashboard", async () => {
    signedIn.value = true;
    await expect(AdminLoginPage()).rejects.toThrow("redirect:/admin");
  });
});
