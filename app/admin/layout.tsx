import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  // Every admin page reads "<Page> · Art Passion Admin" in the browser tab.
  title: {
    default: "Art Passion Admin",
    template: "%s · Art Passion Admin",
  },
  robots: { index: false, follow: false },
};

// Cache-Control: no-store for every /admin route is set in next.config.ts.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
