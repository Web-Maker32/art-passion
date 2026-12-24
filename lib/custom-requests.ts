import "server-only";

import { randomInt } from "node:crypto";
import { Prisma, type CustomRequestStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import {
  customRequestDetailSelect,
  readItemsInside,
  toCustomRequestDetails,
  type CustomRequestDetails,
} from "@/lib/custom-request-details";
import type { CustomRequestData } from "@/lib/custom-request-schema";
import { MAX_CUSTOM_REQUEST_IMAGES } from "@/lib/custom-request-images";
import { getOrderYear } from "@/lib/orders";
import { normalizePakistaniPhone } from "@/lib/phone";
import { storage, type StorageProvider, type VerifiedImageAsset } from "@/lib/storage";

/**
 * Saves custom order requests and serves them to the admin.
 *
 * A request is stored before the owner is emailed, so an email problem can
 * never lose it. Repeats are caught twice over: the same form submission
 * (same idempotency key) and the same details from the same phone within
 * DUPLICATE_WINDOW_MS both return the first request's reference.
 */

export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

// No 0/O or 1/I, so a reference read out over the phone is unambiguous.
const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateCustomRequestReference(now: Date = new Date()): string {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  }
  return `CR-${getOrderYear(now)}-${code}`;
}

export type CustomRequestCreation = {
  status: "created" | "duplicate";
  id: string;
  reference: string;
};

const comparableFields = {
  customerName: true,
  customerEmail: true,
  baseProductSlug: true,
  ...customRequestDetailSelect,
} as const;

type StoredDetails = CustomRequestDetails & {
  customerName: string;
  customerEmail: string | null;
  baseProductSlug: string | null;
};

function toRow(
  data: CustomRequestData,
  baseProductTitle: string | null,
): StoredDetails {
  return {
    customerName: data.customerName,
    customerEmail: data.customerEmail || null,
    baseProductSlug: data.baseProductSlug || null,
    ...toCustomRequestDetails(data, baseProductTitle),
  };
}

export function sameDetails(a: StoredDetails, b: StoredDetails): boolean {
  const key = (row: StoredDetails) =>
    JSON.stringify([
      row.customerName,
      (row.customerEmail ?? "").toLowerCase(),
      row.baseProductSlug,
      row.productType,
      row.theme,
      row.itemIdea,
      row.colours,
      row.coloursSize,
      row.size,
      row.itemsInside.map(({ name, quantity }) => [name, quantity]),
      row.personalisation,
      row.ageRange,
      row.quantity,
      row.neededBy?.getTime() ?? null,
      row.budget,
      row.notes,
      row.giftWrap,
      row.giftNote,
    ]);
  return key(a) === key(b);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function createOnce(
  data: CustomRequestData,
  baseProductTitle: string | null,
  idempotencyKey: string,
  now: Date,
): Promise<CustomRequestCreation> {
  const row = toRow(data, baseProductTitle);
  return prisma.$transaction(async (tx) => {
    // One request per phone at a time, so two identical submissions sent at
    // the same moment cannot both pass the duplicate check below.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`custom-request:${data.customerPhone}`}, 0))`;

    const sameSubmission = await tx.customRequest.findUnique({
      where: { idempotencyKey },
      select: { id: true, reference: true },
    });
    if (sameSubmission) return { status: "duplicate", ...sameSubmission };

    const recent = await tx.customRequest.findMany({
      where: {
        customerPhone: data.customerPhone,
        createdAt: { gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, reference: true, ...comparableFields },
    });
    const repeat = recent.find((existing) =>
      sameDetails(
        { ...existing, itemsInside: readItemsInside(existing.itemsInside) },
        row,
      ),
    );
    if (repeat) {
      return { status: "duplicate", id: repeat.id, reference: repeat.reference };
    }

    let reference = generateCustomRequestReference(now);
    // A clash is about one in a billion, but checking keeps the insert from
    // failing inside the transaction.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const taken = await tx.customRequest.findUnique({
        where: { reference },
        select: { id: true },
      });
      if (!taken) break;
      reference = generateCustomRequestReference(now);
    }

    const created = await tx.customRequest.create({
      data: {
        ...row,
        reference,
        idempotencyKey,
        customerPhone: data.customerPhone,
      },
      select: { id: true, reference: true },
    });
    return { status: "created", ...created };
  });
}

export async function createCustomRequest(
  data: CustomRequestData,
  idempotencyKey: string,
  now: Date = new Date(),
): Promise<CustomRequestCreation | { status: "product_unavailable" }> {
  let baseProductTitle: string | null = null;
  if (data.baseProductSlug) {
    // The title comes from the shop, never from the browser.
    const product = await prisma.product.findFirst({
      where: { slug: data.baseProductSlug, status: "PUBLISHED" },
      select: { title: true },
    });
    if (!product) return { status: "product_unavailable" };
    baseProductTitle = product.title;
  }
  try {
    return await createOnce(data, baseProductTitle, idempotencyKey, now);
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // A racing insert won: either the same submission (found by its key on
    // the second pass) or a reference clash (a fresh reference is drawn).
    return createOnce(data, baseProductTitle, idempotencyKey, now);
  }
}

export async function markOwnerNotified(id: string): Promise<void> {
  await prisma.customRequest.update({
    where: { id },
    data: { ownerNotifiedAt: new Date() },
    select: { id: true },
  });
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const CUSTOM_REQUEST_STATUSES = [
  "NEW",
  "CONTACTED",
  "ACCEPTED",
  "DECLINED",
  "COMPLETED",
] as const satisfies readonly CustomRequestStatus[];

export const ADMIN_REQUESTS_PAGE_SIZE = 25;

const adminListSelect = {
  id: true,
  createdAt: true,
  reference: true,
  status: true,
  customerName: true,
  productType: true,
  itemIdea: true,
  quantity: true,
  neededBy: true,
  ownerNotifiedAt: true,
  giftWrap: true,
  customerPhone: true,
  _count: { select: { images: true } },
} as const;

export const ADMIN_REQUEST_SEARCH_MAX_LENGTH = 64;

/**
 * Read-only search on reference, name and phone. Prisma parameterises every
 * value, so `contains` is safe; the length cap keeps the query bounded.
 */
export function customRequestSearchWhere(
  rawSearch: string | undefined,
): Prisma.CustomRequestWhereInput | null {
  const search = rawSearch?.trim().slice(0, ADMIN_REQUEST_SEARCH_MAX_LENGTH);
  if (!search) return null;
  // Phones are stored as +923XXXXXXXXX; a full number in any accepted format
  // also matches that form.
  const storedPhone = normalizePakistaniPhone(search);
  return {
    OR: [
      { reference: { contains: search, mode: "insensitive" } },
      { customerName: { contains: search, mode: "insensitive" } },
      { customerPhone: { contains: search, mode: "insensitive" } },
      ...(storedPhone && storedPhone !== search
        ? [{ customerPhone: storedPhone }]
        : []),
    ],
  };
}

export type AdminCustomRequestRow = Prisma.CustomRequestGetPayload<{
  select: typeof adminListSelect;
}>;

export async function listAdminCustomRequests({
  status,
  page,
  search,
}: {
  status: CustomRequestStatus | null;
  page: number;
  search?: string;
}): Promise<{
  rows: AdminCustomRequestRow[];
  total: number;
  counts: Record<CustomRequestStatus, number>;
}> {
  const searchWhere = customRequestSearchWhere(search);
  const where: Prisma.CustomRequestWhereInput = {
    ...(status ? { status } : {}),
    ...(searchWhere ?? {}),
  };
  const [rows, total, grouped] = await Promise.all([
    prisma.customRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * ADMIN_REQUESTS_PAGE_SIZE,
      take: ADMIN_REQUESTS_PAGE_SIZE,
      select: adminListSelect,
    }),
    prisma.customRequest.count({ where }),
    // Tab counts honour the search but not the status tab.
    prisma.customRequest.groupBy({
      by: ["status"],
      where: searchWhere ?? {},
      _count: { _all: true },
    }),
  ]);
  const counts = Object.fromEntries(
    CUSTOM_REQUEST_STATUSES.map((s) => [s, 0]),
  ) as Record<CustomRequestStatus, number>;
  for (const group of grouped) counts[group.status] = group._count._all;
  return { rows, total, counts };
}

export async function countNewCustomRequests(): Promise<number> {
  return prisma.customRequest.count({ where: { status: "NEW" } });
}

/** Prisma codes for a table (P2021) or column (P2022) that does not exist. */
const MISSING_SCHEMA_CODES = new Set(["P2021", "P2022"]);

/**
 * The new-request count for the admin badge and dashboard. If the custom
 * request table is not there yet (for example, the migration has not been
 * applied), it returns null so the admin keeps working without a badge.
 * Every other database error is thrown as usual.
 */
export async function countNewCustomRequestsForAdmin(): Promise<number | null> {
  try {
    return await countNewCustomRequests();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      MISSING_SCHEMA_CODES.has(error.code)
    ) {
      logger.warn("custom_request_count_unavailable");
      return null;
    }
    throw error;
  }
}

export async function getAdminCustomRequest(id: string) {
  const request = await prisma.customRequest.findUnique({
    where: { id },
    select: {
      id: true,
      createdAt: true,
      updatedAt: true,
      reference: true,
      status: true,
      customerName: true,
      customerPhone: true,
      customerEmail: true,
      baseProductSlug: true,
      ...customRequestDetailSelect,
      ownerNotifiedAt: true,
      // No photo address: the admin page opens photos through its own route.
      images: {
        orderBy: { position: "asc" },
        select: { id: true, position: true },
      },
    },
  });
  return request
    ? { ...request, itemsInside: readItemsInside(request.itemsInside) }
    : null;
}

export type AdminCustomRequest = NonNullable<
  Awaited<ReturnType<typeof getAdminCustomRequest>>
>;

export async function setCustomRequestStatus(
  id: string,
  status: CustomRequestStatus,
): Promise<boolean> {
  const { count } = await prisma.customRequest.updateMany({
    where: { id },
    data: { status },
  });
  return count === 1;
}

export type DeleteCustomRequestResult = "deleted" | "not_found" | "storage_failed";

/**
 * Deletes only when `confirmReference` matches the stored reference. The
 * customer's photos are deleted from Cloudinary first; if Cloudinary does not
 * confirm every one, the request is kept so no private photo is orphaned.
 */
export async function deleteCustomRequest(
  id: string,
  confirmReference: string,
  store: StorageProvider = storage,
): Promise<DeleteCustomRequestResult> {
  const where = { id, reference: confirmReference.trim().toUpperCase() };
  const request = await prisma.customRequest.findFirst({
    where,
    select: { images: { select: { publicId: true } } },
  });
  if (!request) return "not_found";
  for (const image of request.images) {
    // Both kinds: locking an older photo can stop before its new address is
    // saved, and a photo that is not there counts as deleted.
    for (const access of ["authenticated", "upload"] as const) {
      const destroyed = await store.destroyImage(image.publicId, access);
      if (!destroyed.ok) {
        logger.warn("custom_request_image_delete_failed");
        return "storage_failed";
      }
    }
  }
  // The image rows go with the request (ON DELETE CASCADE).
  const { count } = await prisma.customRequest.deleteMany({ where });
  return count === 1 ? "deleted" : "not_found";
}

// ---------------------------------------------------------------------------
// Customer photos
// ---------------------------------------------------------------------------

export type CommitCustomRequestImageResult =
  | { status: "ok" }
  | { status: "not_found" | "full" | "taken" };

/** True while the request can still take a photo in this position. */
export async function canAttachCustomRequestImage(
  requestId: string,
  position: number,
): Promise<CommitCustomRequestImageResult> {
  const request = await prisma.customRequest.findUnique({
    where: { id: requestId },
    select: { images: { select: { position: true } } },
  });
  if (!request) return { status: "not_found" };
  if (request.images.length >= MAX_CUSTOM_REQUEST_IMAGES) return { status: "full" };
  if (request.images.some((image) => image.position === position)) {
    return { status: "taken" };
  }
  return { status: "ok" };
}

/**
 * Saves the row for an uploaded photo. The unique index on (request,
 * position), with positions 0-2 only, enforces the 3-photo limit even when
 * uploads race.
 */
export async function commitCustomRequestImage({
  requestId,
  position,
  asset,
}: {
  requestId: string;
  position: number;
  asset: VerifiedImageAsset;
}): Promise<CommitCustomRequestImageResult> {
  if (!Number.isInteger(position) || position < 0 || position >= MAX_CUSTOM_REQUEST_IMAGES) {
    return { status: "full" };
  }
  try {
    await prisma.customRequestImage.create({
      data: {
        requestId,
        position,
        publicId: asset.publicId,
        url: asset.url,
        bytes: asset.bytes,
        format: asset.format,
      },
      select: { id: true },
    });
    return { status: "ok" };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { status: "taken" };
      if (error.code === "P2003") return { status: "not_found" };
    }
    throw error;
  }
}

export async function isCustomRequestImageSaved(publicId: string): Promise<boolean> {
  const row = await prisma.customRequestImage.findUnique({
    where: { publicId },
    select: { id: true },
  });
  return row !== null;
}

/** Where one photo is stored, for the admin photo route. */
export async function getCustomRequestImage(
  id: string,
): Promise<{ publicId: string; url: string } | null> {
  return prisma.customRequestImage.findUnique({
    where: { id },
    select: { publicId: true, url: true },
  });
}
