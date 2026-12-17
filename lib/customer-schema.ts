import { z } from "zod";
import { normalizePakistaniPhone } from "@/lib/phone";

export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only reads the first 72 bytes, so longer passwords are refused. */
export const PASSWORD_MAX_BYTES = 72;

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .max(254, "Enter a shorter email address.")
  .pipe(z.email("Enter a valid email address."))
  .transform((value) => value.toLowerCase());

const newPassword = z
  .string()
  .min(
    PASSWORD_MIN_LENGTH,
    `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  )
  .refine(
    (value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES,
    "Use a shorter password.",
  );

export const signUpSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your name.")
      .max(100, "Enter a shorter name."),
    email,
    password: newPassword,
    honeypot: z.string().max(0, "Invalid submission.").optional().default(""),
  })
  .strict();

export const logInSchema = z
  .object({
    email,
    // Never trimmed or length-checked beyond a sane cap: the stored hash decides.
    password: z.string().min(1, "Enter your password.").max(200),
  })
  .strict();

export const forgotPasswordSchema = z.object({ email }).strict();

export const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .regex(/^[a-f0-9]{64}$/i, "This reset link is not valid."),
    password: newPassword,
  })
  .strict();

/**
 * Set a password (Google-only customers) or change it. The current password
 * is required by the server only when the account already has one.
 */
export const setPasswordSchema = z
  .object({
    currentPassword: z.string().max(200).optional().default(""),
    newPassword,
  })
  .strict();

export type SetPasswordInput = z.input<typeof setPasswordSchema>;

/** The word sent with every delete request, so a stray call deletes nothing. */
export const DELETE_ACCOUNT_CONFIRMATION = "DELETE";

/**
 * Delete my account. The password is required by the server only when the
 * account has one; Google-only customers confirm without it.
 */
export const deleteAccountSchema = z
  .object({
    confirm: z.literal(DELETE_ACCOUNT_CONFIRMATION, {
      error: "Confirm that you want to delete your account.",
    }),
    password: z.string().max(200).optional().default(""),
  })
  .strict();

export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().default("");

/** Saved details. Everything except the name is optional. */
export const customerDetailsSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your name.")
      .max(100, "Enter a shorter name."),
    phone: z
      .string()
      .trim()
      .max(40)
      .optional()
      .default("")
      .transform((value, context) => {
        if (!value) return "";
        const normalized = normalizePakistaniPhone(value);
        if (!normalized) {
          context.addIssue({
            code: "custom",
            message: "Enter a valid Pakistani mobile number.",
          });
          return z.NEVER;
        }
        return normalized;
      }),
    addressLine1: optionalText(500),
    city: optionalText(100),
    province: optionalText(100),
    postalCode: optionalText(20),
  })
  .strict();

export type SignUpInput = z.input<typeof signUpSchema>;
export type LogInInput = z.input<typeof logInSchema>;
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
export type CustomerDetailsInput = z.input<typeof customerDetailsSchema>;
export type CustomerDetailsData = z.output<typeof customerDetailsSchema>;

/** First message per field, for inline form errors. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}
