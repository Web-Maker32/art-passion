"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertAdmin } from "@/lib/admin-auth";
import {
  CUSTOM_REQUEST_STATUSES,
  deleteCustomRequest,
  setCustomRequestStatus,
} from "@/lib/custom-requests";
import { logger } from "@/lib/logger";

export type AdminCustomRequestActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

const unauthorizedResult: AdminCustomRequestActionResult = {
  success: false,
  message: "Your session expired. Please sign in again.",
};

const idSchema = z.string().min(1).max(128);

const statusInputSchema = z
  .object({ id: idSchema, status: z.enum(CUSTOM_REQUEST_STATUSES) })
  .strict();

// The admin types the reference to confirm, so a stray click cannot delete.
const deleteInputSchema = z
  .object({ id: idSchema, confirmReference: z.string().trim().max(32) })
  .strict();

function refresh(id: string): void {
  revalidatePath("/admin");
  revalidatePath("/admin/requests");
  revalidatePath(`/admin/requests/${id}`);
}

export async function updateCustomRequestStatus(
  input: unknown,
): Promise<AdminCustomRequestActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;

  const parsed = statusInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "Choose a valid status." };
  }

  try {
    const updated = await setCustomRequestStatus(
      parsed.data.id,
      parsed.data.status,
    );
    if (!updated) {
      return { success: false, message: "That request could not be found." };
    }
    refresh(parsed.data.id);
    return { success: true, message: "Status updated." };
  } catch {
    logger.error("admin_request_failed");
    return { success: false, message: "The status could not be saved." };
  }
}

export async function deleteAdminCustomRequest(
  input: unknown,
): Promise<AdminCustomRequestActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;

  const parsed = deleteInputSchema.safeParse(input);
  if (!parsed.success || !parsed.data.confirmReference) {
    return {
      success: false,
      message: "Type the reference exactly to confirm the delete.",
    };
  }

  try {
    // Deletes only when the typed reference matches the stored one.
    const deleted = await deleteCustomRequest(
      parsed.data.id,
      parsed.data.confirmReference,
    );
    if (deleted === "storage_failed") {
      return {
        success: false,
        message:
          "The photos could not be deleted from Cloudinary, so the request was kept. Try again in a few minutes.",
      };
    }
    if (deleted !== "deleted") {
      return {
        success: false,
        message:
          "Nothing was deleted. Check the reference you typed and try again.",
      };
    }
    refresh(parsed.data.id);
    return { success: true, message: "Request deleted." };
  } catch {
    logger.error("admin_request_failed");
    return { success: false, message: "The request could not be deleted." };
  }
}
