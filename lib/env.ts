import { z } from "zod";

/** Browsers keep a cookie for at most 400 days, so that is the longest login. */
export const CUSTOMER_SESSION_MAX_DAYS = 400;

/** How many days a customer login lasts. Not set (or blank) means 400. */
export const customerSessionDaysSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() || undefined : value),
  z.coerce
    .number()
    .int("CUSTOMER_SESSION_DAYS must be a whole number of days")
    .min(1, "CUSTOMER_SESSION_DAYS must be at least 1")
    .max(CUSTOMER_SESSION_MAX_DAYS, `CUSTOMER_SESSION_DAYS can be at most ${CUSTOMER_SESSION_MAX_DAYS} (the longest browsers allow)`)
    .default(CUSTOMER_SESSION_MAX_DAYS),
);

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required to connect to Neon"),
  CART_COOKIE_SECRET: z.string().min(32, "CART_COOKIE_SECRET must be at least 32 characters"),
  ORDER_ACCESS_SECRET: z.string().min(32, "ORDER_ACCESS_SECRET must be at least 32 characters"),
  ADMIN_SESSION_SECRET: z.string().min(32, "ADMIN_SESSION_SECRET must be at least 32 characters"),
  // Signs customer login cookies. Separate from the admin secret on purpose.
  CUSTOMER_SESSION_SECRET: z.string().min(32, "CUSTOMER_SESSION_SECRET must be at least 32 characters"),
  CUSTOMER_SESSION_DAYS: customerSessionDaysSchema,
  WHATSAPP_NUMBER: z.string().min(10, "Valid WhatsApp number is required"),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  CLOUDINARY_CLOUD_NAME: z.string().min(1, "CLOUDINARY_CLOUD_NAME is required for image uploads"),
  CLOUDINARY_API_KEY: z.string().min(1, "CLOUDINARY_API_KEY is required for image uploads"),
  CLOUDINARY_API_SECRET: z.string().min(1, "CLOUDINARY_API_SECRET is required for image uploads"),
  // Owner new-order email (Resend). Optional on purpose: the shop keeps working
  // without them, the notification is simply skipped and logged once.
  RESEND_API_KEY: z.string().trim().optional(),
  ORDER_NOTIFY_EMAIL: z.string().trim().optional(),
  EMAIL_FROM: z.string().trim().optional(),
  UPSTASH_REDIS_REST_URL: z.string().trim().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().trim().optional(),
  // "Continue with Google". Optional: the button is hidden unless both are set.
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  // The owner's email. A logged-in customer with this email (verified Google
  // or password account) sees a "Go to admin" link. The link grants nothing:
  // /admin keeps its own login. Optional: no link when unset.
  ADMIN_EMAIL: z.string().trim().optional(),
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  CART_COOKIE_SECRET: process.env.CART_COOKIE_SECRET,
  ORDER_ACCESS_SECRET: process.env.ORDER_ACCESS_SECRET,
  ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
  CUSTOMER_SESSION_SECRET: process.env.CUSTOMER_SESSION_SECRET,
  CUSTOMER_SESSION_DAYS: process.env.CUSTOMER_SESSION_DAYS,
  WHATSAPP_NUMBER: process.env.WHATSAPP_NUMBER,
  // A blank value means "not set" (falls back to localhost), instead of
  // failing startup. Vercel production builds refuse that fallback; see
  // lib/seo/production-site-url.ts.
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL?.trim() || undefined,
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  ORDER_NOTIFY_EMAIL: process.env.ORDER_NOTIFY_EMAIL,
  EMAIL_FROM: process.env.EMAIL_FROM,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
});