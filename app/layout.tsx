import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fraunces, Geist } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "@/components/ui/sonner";
import { siteConfig } from "@/lib/site-config";
import {
  SITE_DEFAULT_DESCRIPTION,
  SITE_DEFAULT_TITLE,
  shareMetadata,
} from "@/lib/seo/share-metadata";
import { getSiteUrl } from "@/lib/seo/site-url";
import { siteVerificationMetadata } from "@/lib/seo/site-verification";
import "./globals.css";

// Two self-hosted families: Geist for clean body copy, Fraunces (with its SOFT
// axis) for friendly, handmade-feeling headings and the brand wordmark.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
  axes: ["SOFT"],
});

// The home page description doubles as the default for any route that does not
// set its own. Canonicals and og:url are set per page, never here, so a page
// cannot inherit the home page URL.
export const metadata: Metadata = {
  // No path: the layout sets no og:url, so no page inherits the home URL.
  ...shareMetadata({
    title: SITE_DEFAULT_TITLE,
    description: SITE_DEFAULT_DESCRIPTION,
  }),
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: SITE_DEFAULT_TITLE,
    template: `%s | ${siteConfig.storeName}`,
  },
  description: SITE_DEFAULT_DESCRIPTION,
  applicationName: siteConfig.storeName,
  // Google Search Console code, from the GOOGLE_SITE_VERIFICATION setting.
  ...siteVerificationMetadata(),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          disableTransitionOnChange
          enableSystem
        >
          {children}
          <Toaster />
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
