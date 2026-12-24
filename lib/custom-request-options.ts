import "server-only";

import { Prisma } from "@/generated/prisma/client";
import {
  MAX_CUSTOM_OPTIONS_PER_KIND,
  type AdminCustomOptionLists,
  type CustomOptionKind,
  type CustomOrderOptions,
} from "@/lib/custom-request-options-schema";
import { prisma } from "@/lib/db";

/**
 * Reads and edits the lists behind the custom order form. Requests keep the
 * words the customer saw, so nothing here changes a request already sent.
 */

export type CustomOptionResult =
  | { status: "ok" }
  | { status: "not_found" | "name_taken" | "full" };

const inOrder = [{ position: "asc" }, { name: "asc" }] as const;

export async function listAdminCustomOptions(): Promise<AdminCustomOptionLists> {
  const rows = await prisma.customRequestOption.findMany({
    orderBy: [...inOrder],
    select: { id: true, kind: true, name: true, hidden: true },
  });
  const lists: AdminCustomOptionLists = {
    PRODUCT_TYPE: [],
    THEME: [],
    COLOUR: [],
    SIZE: [],
  };
  for (const { kind, ...option } of rows) lists[kind].push(option);
  return lists;
}

export async function getCustomOrderOptions(): Promise<CustomOrderOptions> {
  const lists = await listAdminCustomOptions();
  const shown = (kind: CustomOptionKind) =>
    lists[kind].filter(({ hidden }) => !hidden).map(({ name }) => name);
  return {
    productTypes: shown("PRODUCT_TYPE"),
    themes: shown("THEME"),
    colours: shown("COLOUR"),
    sizes: shown("SIZE"),
  };
}

/** Runs one change at a time per list, so positions and names stay unique. */
async function changeList(
  kind: CustomOptionKind,
  work: (tx: Prisma.TransactionClient) => Promise<CustomOptionResult>,
): Promise<CustomOptionResult> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`custom-option:${kind}`}, 0))`;
    return work(tx);
  });
}

async function kindOf(id: string): Promise<CustomOptionKind | null> {
  const option = await prisma.customRequestOption.findUnique({
    where: { id },
    select: { kind: true },
  });
  return option?.kind ?? null;
}

async function isNameTaken(
  tx: Prisma.TransactionClient,
  kind: CustomOptionKind,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  // Compared here, not in the query: a case-insensitive match in the database
  // would read % and _ in a name as wildcards.
  const options = await tx.customRequestOption.findMany({
    where: { kind },
    select: { id: true, name: true },
  });
  return options.some(
    (option) =>
      option.id !== exceptId &&
      option.name.toLowerCase() === name.toLowerCase(),
  );
}

export async function createCustomOption(
  kind: CustomOptionKind,
  name: string,
): Promise<CustomOptionResult> {
  return changeList(kind, async (tx) => {
    if (await isNameTaken(tx, kind, name)) return { status: "name_taken" };
    const { _count, _max } = await tx.customRequestOption.aggregate({
      where: { kind },
      _count: { _all: true },
      _max: { position: true },
    });
    if (_count._all >= MAX_CUSTOM_OPTIONS_PER_KIND) return { status: "full" };
    await tx.customRequestOption.create({
      data: { kind, name, position: (_max.position ?? -1) + 1 },
      select: { id: true },
    });
    return { status: "ok" };
  });
}

export async function renameCustomOption(
  id: string,
  name: string,
): Promise<CustomOptionResult> {
  const kind = await kindOf(id);
  if (!kind) return { status: "not_found" };
  return changeList(kind, async (tx) => {
    if (await isNameTaken(tx, kind, name, id)) return { status: "name_taken" };
    const { count } = await tx.customRequestOption.updateMany({
      where: { id },
      data: { name },
    });
    return { status: count === 1 ? "ok" : "not_found" };
  });
}

export async function setCustomOptionHidden(
  id: string,
  hidden: boolean,
): Promise<CustomOptionResult> {
  const { count } = await prisma.customRequestOption.updateMany({
    where: { id },
    data: { hidden },
  });
  return { status: count === 1 ? "ok" : "not_found" };
}

/** Swaps an option with its neighbour. At the end of the list it stays put. */
export async function moveCustomOption(
  id: string,
  direction: "up" | "down",
): Promise<CustomOptionResult> {
  const kind = await kindOf(id);
  if (!kind) return { status: "not_found" };
  return changeList(kind, async (tx) => {
    const options = await tx.customRequestOption.findMany({
      where: { kind },
      orderBy: [...inOrder],
      select: { id: true, position: true },
    });
    const from = options.findIndex((option) => option.id === id);
    if (from === -1) return { status: "not_found" };
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= options.length) return { status: "ok" };
    const [moved] = options.splice(from, 1);
    options.splice(to, 0, moved);
    for (const [position, option] of options.entries()) {
      if (option.position === position) continue;
      await tx.customRequestOption.update({
        where: { id: option.id },
        data: { position },
        select: { id: true },
      });
    }
    return { status: "ok" };
  });
}
