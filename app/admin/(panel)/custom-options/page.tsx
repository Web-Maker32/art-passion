import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CustomOptionsManager } from "@/components/admin/custom-options-manager";
import { requireAdmin } from "@/lib/admin-auth";
import { listAdminCustomOptions } from "@/lib/custom-request-options";

export const metadata: Metadata = {
  title: "Custom order lists",
  robots: { index: false, follow: false },
};

// requireAdmin() reads the session cookie, so this page renders per request.
export const instant = false;

export default async function AdminCustomOptionsPage() {
  await requireAdmin();
  const lists = await listAdminCustomOptions();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Custom order lists"
        description="What customers can choose on the custom order page. They can always type something else. Changes here never alter requests you already have."
      />
      <CustomOptionsManager lists={lists} />
    </div>
  );
}
