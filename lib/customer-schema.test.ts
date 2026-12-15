import { describe, expect, it } from "vitest";
import {
  customerDetailsSchema,
  logInSchema,
  resetPasswordSchema,
  signUpSchema,
} from "@/lib/customer-schema";

describe("customer schemas", () => {
  it("lowercases and trims the email on sign up", () => {
    const parsed = signUpSchema.parse({
      name: "  Ayesha Khan ",
      email: "  Ayesha@Example.COM ",
      password: "long enough",
    });
    expect(parsed.email).toBe("ayesha@example.com");
    expect(parsed.name).toBe("Ayesha Khan");
  });

  it("asks for at least 8 characters", () => {
    const result = signUpSchema.safeParse({
      name: "Ayesha",
      email: "a@example.com",
      password: "short",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Use at least 8 characters.");
  });

  it("refuses passwords bcrypt would cut off (over 72 bytes)", () => {
    const tooLong = "é".repeat(37); // 74 bytes in UTF-8
    expect(
      signUpSchema.safeParse({ name: "Ayesha", email: "a@example.com", password: tooLong })
        .success,
    ).toBe(false);
    expect(
      signUpSchema.safeParse({ name: "Ayesha", email: "a@example.com", password: "x".repeat(72) })
        .success,
    ).toBe(true);
  });

  it("rejects extra fields such as a role or customer id", () => {
    expect(
      signUpSchema.safeParse({
        name: "Ayesha",
        email: "a@example.com",
        password: "long enough",
        role: "ADMIN",
      }).success,
    ).toBe(false);
    expect(
      customerDetailsSchema.safeParse({ name: "Ayesha", customerId: "cust_victim" }).success,
    ).toBe(false);
  });

  it("does not trim the login password", () => {
    expect(logInSchema.parse({ email: "a@example.com", password: " pw " }).password).toBe(" pw ");
  });

  it("only accepts 64-character hex reset tokens", () => {
    const password = "new password";
    expect(resetPasswordSchema.safeParse({ token: "a".repeat(64), password }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ token: "a".repeat(63), password }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token: "z".repeat(64), password }).success).toBe(false);
  });

  it("normalises a saved phone number and allows it to be empty", () => {
    expect(customerDetailsSchema.parse({ name: "Ayesha", phone: "0300 1234567" }).phone).toBe(
      "+923001234567",
    );
    expect(customerDetailsSchema.parse({ name: "Ayesha", phone: "" }).phone).toBe("");
    expect(customerDetailsSchema.safeParse({ name: "Ayesha", phone: "12345" }).success).toBe(false);
  });
});
