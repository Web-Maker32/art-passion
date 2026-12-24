import "server-only";

import { after } from "next/server";
import {
  customRequestDetailSelect,
  readItemsInside,
} from "@/lib/custom-request-details";
import { prisma } from "@/lib/db";
import { getOwnerEmailConfig } from "@/lib/email/config";
import { buildOwnerCustomRequestEmail } from "@/lib/email/custom-request-template";
import { sendOwnerEmail } from "@/lib/email/send-owner-email";
import type { OwnerEmailResult } from "@/lib/email/send-owner-new-order";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

/**
 * Emails the owner about a saved custom request and, once Resend accepts it,
 * stamps ownerNotifiedAt so admin can show whether the email went out.
 *
 * Never throws: the request is already saved, and an email problem must not
 * change what the customer sees.
 */
export async function sendOwnerCustomRequestEmail(
  id: string,
  photosChosen = 0,
): Promise<OwnerEmailResult> {
  const config = getOwnerEmailConfig();
  if (!config) return { status: "skipped" };

  try {
    const request = await prisma.customRequest.findUnique({
      where: { id },
      select: {
        reference: true,
        createdAt: true,
        customerName: true,
        customerPhone: true,
        customerEmail: true,
        ...customRequestDetailSelect,
      },
    });
    if (!request) {
      logger.warn("notification_failed");
      return { status: "failed" };
    }

    const siteUrl = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
    const message = buildOwnerCustomRequestEmail(
      { ...request, itemsInside: readItemsInside(request.itemsInside) },
      {
        adminRequestUrl: `${siteUrl}/admin/requests/${encodeURIComponent(id)}`,
        photosChosen,
      },
    );
    const sent = await sendOwnerEmail(config, message, `custom-request/${id}`);
    if (!sent) {
      logger.warn("notification_failed");
      return { status: "failed" };
    }

    await prisma.customRequest.update({
      where: { id },
      data: { ownerNotifiedAt: new Date() },
      select: { id: true },
    });
    return { status: "sent" };
  } catch {
    logger.warn("notification_failed");
    return { status: "failed" };
  }
}

/** Runs the email after the response, like the new-order notification. */
export function notifyOwnerOfCustomRequest(id: string, photosChosen = 0): void {
  const run = async (): Promise<void> => {
    try {
      await sendOwnerCustomRequestEmail(id, photosChosen);
    } catch {
      logger.warn("notification_failed");
    }
  };
  try {
    after(run);
  } catch {
    void run();
  }
}
