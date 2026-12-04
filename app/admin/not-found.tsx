import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

// Keeps notFound() calls under /admin (such as an unknown order on the print
// page) in the plain admin look, instead of the storefront 404.
export default function AdminNotFound() {
  return (
    <main className="bg-background flex min-h-dvh items-center justify-center px-4 py-16">
      <div className="bg-card shadow-card w-full max-w-md rounded-[12px] border p-6 text-center sm:p-8">
        <span className="bg-muted text-muted-foreground mx-auto inline-flex size-14 items-center justify-center rounded-[12px]">
          <SearchX aria-hidden="true" className="size-6" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold text-balance">
          Not found
        </h1>
        <p className="text-muted-foreground mx-auto mt-3 max-w-sm text-sm leading-6">
          This item does not exist or was removed.
        </p>
        <div className="mt-7 flex justify-center">
          <Link className={buttonVariants({ variant: "outline" })} href="/admin">
            Back to admin
          </Link>
        </div>
      </div>
    </main>
  );
}
