"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { assertAdmin } from "@/lib/admin-auth";
import {
  createCustomOption,
  moveCustomOption,
  renameCustomOption,
  setCustomOptionHidden,
  type CustomOptionResult,
} from "@/lib/custom-request-options";
import {
  createCustomOptionSchema,
  hideCustomOptionSchema,
  MAX_CUSTOM_OPTIONS_PER_KIND,
  moveCustomOptionSchema,
  renameCustomOptionSchema,
} from "@/lib/custom-request-options-schema";
import { logger } from "@/lib/logger";

export type AdminCustomOptionActionResult = {
  success: boolean;
  message: string;
};

const unauthorizedResult: AdminCustomOptionActionResult = {
  success: false,
  message: "Your session expired. Please sign in again.",
};

const problems: Record<Exclude<CustomOptionResult["status"], "ok">, string> = {
  not_found: "That option could not be found. Refresh the page.",
  name_taken: "That name is already in this list. It may be hidden.",
  full: `This list is full. It can hold ${MAX_CUSTOM_OPTIONS_PER_KIND} options.`,
};

async function run<T>(
  schema: z.ZodType<T>,
  input: unknown,
  change: (data: T) => Promise<CustomOptionResult>,
  done: (data: T) => string,
): Promise<AdminCustomOptionActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Check the name.",
    };
  }
  try {
    const result = await change(parsed.data);
    if (result.status !== "ok") {
      return { success: false, message: problems[result.status] };
    }
    revalidatePath("/admin/custom-options");
    revalidatePath("/custom-order");
    return { success: true, message: done(parsed.data) };
  } catch {
    logger.error("admin_request_failed");
    return {
      success: false,
      message: "The change could not be saved. Please try again.",
    };
  }
}

export async function createAdminCustomOption(
  input: unknown,
): Promise<AdminCustomOptionActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;
  return run(
    createCustomOptionSchema,
    input,
    ({ kind, name }) => createCustomOption(kind, name),
    ({ name }) => `${name} added.`,
  );
}

export async function renameAdminCustomOption(
  input: unknown,
): Promise<AdminCustomOptionActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;
  return run(
    renameCustomOptionSchema,
    input,
    ({ id, name }) => renameCustomOption(id, name),
    ({ name }) => `Renamed to ${name}.`,
  );
}

export async function hideAdminCustomOption(
  input: unknown,
): Promise<AdminCustomOptionActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;
  return run(
    hideCustomOptionSchema,
    input,
    ({ id, hidden }) => setCustomOptionHidden(id, hidden),
    ({ hidden }) =>
      hidden ? "Hidden from customers." : "Customers can choose it again.",
  );
}

export async function moveAdminCustomOption(
  input: unknown,
): Promise<AdminCustomOptionActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;
  return run(
    moveCustomOptionSchema,
    input,
    ({ id, direction }) => moveCustomOption(id, direction),
    () => "Order saved.",
  );
}
