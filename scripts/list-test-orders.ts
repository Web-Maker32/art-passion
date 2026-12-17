import { PrismaNeon } from "@prisma/adapter-neon";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client";
import { formatPrice } from "../lib/format";

/**
 * Lists every order so the owner can spot test orders before launch.
 * Read-only: it only runs one SELECT and changes nothing.
 *
 * Prints order number, status, created date, total, customer name and the
 * items. Never prints phone numbers, emails or addresses.
 *
 * Like db:backup, it reads the connection only from the shell environment
 * (DIRECT_URL, else DATABASE_URL) and never from .env.local. Usage:
 *   pnpm db:list-orders
 */
async function main() {
  const connection = z
    .string()
    .max(8192)
    .url()
    .refine((value) => /^postgres(?:ql)?:\/\//.test(value))
    .safeParse(process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim());
  if (!connection.success) {
    throw new Error("Set DIRECT_URL (preferred) or DATABASE_URL in your shell before listing orders.");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaNeon({ connectionString: connection.data }),
  });
  try {
    const orders = await prisma.order.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        orderNumber: true,
        status: true,
        createdAt: true,
        total: true,
        customerName: true,
        stockRestoredAt: true,
        items: { select: { productTitle: true, quantity: true } },
      },
    });

    if (orders.length === 0) {
      console.info("No orders found.");
      return;
    }
    console.info(`${orders.length} order(s), oldest first:\n`);
    for (const order of orders) {
      const items = order.items
        .map((item) => `${item.quantity} x ${item.productTitle}`)
        .join(", ");
      const restocked = order.stockRestoredAt ? " (stock put back)" : "";
      console.info(
        [
          order.orderNumber,
          `${order.status}${restocked}`,
          order.createdAt.toISOString().slice(0, 16).replace("T", " ") + " UTC",
          formatPrice(order.total),
          order.customerName,
          items || "no items",
        ].join("  |  "),
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Only this script's own message is printed; driver errors can contain connection details.
  const known = error instanceof Error && error.message.startsWith("Set DIRECT_URL");
  console.error(known ? (error as Error).message : "Orders could not be listed. Check the connection and try again.");
  process.exitCode = 1;
});
