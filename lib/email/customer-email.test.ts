import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  RESEND_API_KEY: undefined as string | undefined,
  EMAIL_FROM: undefined as string | undefined,
}));
vi.mock("@/lib/env", () => ({ env }));

import { canEmailCustomers, emailFromDomain } from "@/lib/email/customer-email";

afterEach(() => {
  env.RESEND_API_KEY = undefined;
  env.EMAIL_FROM = undefined;
});

describe("emailFromDomain", () => {
  it.each([
    ["Art Passion <hello@Shop.pk>", "shop.pk"],
    ["hello@shop.pk", "shop.pk"],
    ["Art Passion <onboarding@resend.dev>", "resend.dev"],
    ["no address", null],
    ["broken@", null],
  ])("%s -> %s", (from, domain) => {
    expect(emailFromDomain(from)).toBe(domain);
  });
});

describe("canEmailCustomers", () => {
  it("is off without Resend or a sender", () => {
    expect(canEmailCustomers()).toBe(false);
    env.EMAIL_FROM = "Art Passion <hello@shop.pk>";
    expect(canEmailCustomers()).toBe(false);
  });

  it("is off with Resend's test sender, which only reaches the account owner", () => {
    env.RESEND_API_KEY = "test-key";
    env.EMAIL_FROM = "Art Passion <onboarding@resend.dev>";
    expect(canEmailCustomers()).toBe(false);
  });

  it("turns on with the shop's own domain", () => {
    env.RESEND_API_KEY = "test-key";
    env.EMAIL_FROM = "Art Passion <hello@shop.pk>";
    expect(canEmailCustomers()).toBe(true);
  });
});
