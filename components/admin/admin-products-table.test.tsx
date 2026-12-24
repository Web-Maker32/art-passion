import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { push, duplicateAdminProduct } = vi.hoisted(() => ({
  push: vi.fn(),
  duplicateAdminProduct: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/actions/admin-products", () => ({
  duplicateAdminProduct,
  updateAdminVariantStock: vi.fn(),
}));

import { AdminProductsTable } from "@/components/admin/admin-products-table";
import type { AdminProductListRow } from "@/lib/queries/admin-products";

function product(id: string, title: string): AdminProductListRow {
  return {
    id,
    title,
    slug: id,
    status: "PUBLISHED",
    category: "Cards",
    madeToOrder: false,
    minPrice: 500,
    maxPrice: 500,
    totalStock: 3,
    thumbnail: null,
    variants: [],
  };
}

/** Renders the list and opens the menu of the first row in the table. */
async function openFirstRowMenu() {
  const user = userEvent.setup();
  render(
    <AdminProductsTable
      products={[product("one", "First"), product("two", "Second")]}
    />,
  );
  const table = screen.getByRole("table");
  const trigger = within(table).getByRole("button", {
    name: "More actions for First",
  });
  await user.click(trigger);
  const menu = await screen.findByRole("menu");
  return { user, table, trigger, menu };
}

beforeEach(() => {
  push.mockReset();
  duplicateAdminProduct.mockReset();
});
afterEach(() => cleanup());

describe("product row menu", () => {
  it("opens outside the table so the scroll area cannot cut it off", async () => {
    const { table, menu } = await openFirstRowMenu();
    expect(table.contains(menu)).toBe(false);
    expect(
      within(menu).getByRole("menuitem", { name: "Duplicate" }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "View on store" }),
    ).toHaveAttribute("href", "/products/one");
  });

  it("closes on Escape and returns focus to its button", async () => {
    const { user, trigger } = await openFirstRowMenu();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("does not open the editor when the menu itself is clicked", async () => {
    const { user, menu } = await openFirstRowMenu();
    await user.click(menu);
    expect(push).not.toHaveBeenCalled();
  });

  it("duplicates once and stays disabled while the copy is being made", async () => {
    let finish: (value: unknown) => void = () => {};
    duplicateAdminProduct.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { user, trigger, menu } = await openFirstRowMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Duplicate" }));
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    await user.click(trigger);
    expect(
      await screen.findByRole("menuitem", { name: "Copying…" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(duplicateAdminProduct).toHaveBeenCalledTimes(1);

    finish({ success: true, message: "Copied", productId: "copy" });
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/admin/products/copy"),
    );
  });
});
