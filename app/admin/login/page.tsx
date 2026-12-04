import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { resolveAdminUserId } from "@/lib/admin-auth";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { AdminThemeToggle } from "@/components/admin/admin-theme-toggle";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: { absolute: "Admin sign in · Art Passion" },
  robots: { index: false, follow: false },
};

// cacheComponents: resolveAdminUserId() reads the session cookie and evaluates
// Date.now(), which blocks prerendering. Render this page at request time.
export const instant = false;

export default async function AdminLoginPage() {
  if (await resolveAdminUserId()) {
    redirect("/admin");
  }

  return (
    // bg-cta-band: the dark green brand gradient with a soft gold glow.
    <main className="bg-cta-band flex min-h-dvh w-full items-center justify-center overflow-x-hidden px-4 py-10 sm:py-16">
      <div className="w-full max-w-md">
        <div className="bg-card text-card-foreground shadow-card relative w-full rounded-2xl border p-6 sm:p-8">
          <AdminThemeToggle className="absolute top-3 right-3" />
          <div className="flex flex-col items-center text-center">
            <Logo priority size={72} variant="badge" />
            <p className="font-heading mt-3 text-lg font-semibold tracking-wide">
              Art Passion
            </p>
            <h1 className="mt-4 text-2xl font-semibold">Admin sign in</h1>
            <p className="text-muted-foreground mt-1.5 text-sm leading-6">
              Sign in to manage orders, products and requests.
            </p>
          </div>
          <div className="mt-8">
            <AdminLoginForm />
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center gap-3 text-center text-sm [--focus-ring:var(--gold-light)]">
          <Link
            className="text-brand-foreground hover-fine:hover:text-gold-light inline-flex min-h-11 items-center gap-2 rounded-md px-3 font-medium underline-offset-4 hover-fine:hover:underline"
            href="/"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to store
          </Link>
          <p className="text-brand-foreground/90 inline-flex items-center gap-1.5 text-xs">
            <ShieldCheck aria-hidden="true" className="size-3.5" />
            Authorised use only
          </p>
        </div>
      </div>
    </main>
  );
}
