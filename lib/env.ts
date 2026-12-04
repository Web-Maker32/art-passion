import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required to connect to Neon"),
  CART_COOKIE_SECRET: z.string().min(32, "CART_COOKIE_SECRET must be at least 32 characters"),
  ORDER_ACCESS_SECRET: z.string().min(32, "ORDER_ACCESS_SECRET must be at least 32 characters"),
  ADMIN_SESSION_SECRET: z.string().min(32, "ADMIN_SESSION_SECRET must be at least 32 characters"),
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
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  CART_COOKIE_SECRET: process.env.CART_COOKIE_SECRET,
  ORDER_ACCESS_SECRET: process.env.ORDER_ACCESS_SECRET,
  ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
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
});