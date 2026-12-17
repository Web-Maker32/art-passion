import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { push, searchParamsMock } = vi.hoisted(() => ({
  push: vi.fn(),
  searchParamsMock: { value: new URLSearchParams() },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/products",
  useRouter: () => ({ push }),
  useSearchParams: () => searchParamsMock.value,
}));

import { ProductFiltersPanel } from "@/components/storefront/product-filters";
import { parseProductFilters } from "@/lib/product-filters";

const categories = [
  { id: "c1", name: "Felt Play Sets", slug: "felt-sets" },
] as Parameters<typeof ProductFiltersPanel>[0]["categories"];

function renderPanel(query = "", props: { lockedCategory?: string } = {}) {
  searchParamsMock.value = new URLSearchParams(query);
  const filters = parseProductFilters(Object.fromEntries(searchParamsMock.value));
  return render(
    <ProductFiltersPanel
      categories={categories}
      filters={filters}
      resultCount={1}
      {...props}
    />,
  );
}

/** The desktop form: the one that is not inside the drawer. */
function desktopForm() {
  const forms = document.querySelectorAll("form");
  return within(forms[0] as HTMLElement);
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("ProductFiltersPanel", () => {
  it("has no Sort field in the filter form; sorting is its own toolbar dropdown", () => {
    renderPanel();
    const form = desktopForm();
    expect(form.queryByText("Sort by")).not.toBeInTheDocument();
    expect(form.queryByRole("combobox", { name: /sort/i })).not.toBeInTheDocument();
    // Toolbar dropdowns: one for desktop, one for mobile.
    expect(screen.getAllByRole("combobox", { name: "Sort by" })).toHaveLength(2);
  });

  it("shows the fields, the in-stock toggle, then Clear and Apply filters", () => {
    renderPanel();
    const form = desktopForm();
    for (const name of ["Category", "Product type"]) {
      expect(form.getByLabelText(name)).toBeInTheDocument();
    }
    for (const name of ["Min price", "Max price"]) {
      expect(form.getByRole("spinbutton", { name })).toBeInTheDocument();
    }
    expect(form.getByRole("checkbox", { name: "In stock only" })).toBeInTheDocument();
    const clear = form.getByRole("button", { name: "Clear" });
    const apply = form.getByRole("button", { name: "Apply filters" });
    expect(clear).toHaveAttribute("data-slot", "button");
    expect(clear).toHaveClass("border", "shadow-soft");
    expect(clear).not.toHaveClass("hover-fine:hover:underline");
    // Clear sits just before Apply in the same row.
    expect(clear.nextElementSibling).toBe(apply);
  });

  it("keeps the toolbar sort when applying filters", () => {
    renderPanel("sort=price-asc");
    const form = desktopForm();
    fireEvent.change(form.getByRole("spinbutton", { name: "Min price" }), {
      target: { value: "500" },
    });
    fireEvent.click(form.getByRole("button", { name: "Apply filters" }));
    expect(push).toHaveBeenCalledWith("/products?sort=price-asc&minPrice=500", {
      scroll: false,
    });
  });

  it("sorts from the toolbar without touching the filters", () => {
    renderPanel("type=KIT&page=2");
    fireEvent.change(screen.getAllByRole("combobox", { name: "Sort by" })[0], {
      target: { value: "price-desc" },
    });
    expect(push).toHaveBeenCalledWith("/products?type=KIT&sort=price-desc", {
      scroll: false,
    });
  });

  it("Clear removes every filter but keeps the sort", () => {
    renderPanel("category=felt-sets&type=KIT&minPrice=100&maxPrice=900&inStock=true&sort=price-asc");
    fireEvent.click(desktopForm().getByRole("button", { name: "Clear" }));
    expect(push).toHaveBeenCalledWith("/products?sort=price-asc", { scroll: false });
  });

  it("leaves out Category on a category page", () => {
    renderPanel("", { lockedCategory: "felt-sets" });
    expect(desktopForm().queryByLabelText("Category")).not.toBeInTheDocument();
  });
});
