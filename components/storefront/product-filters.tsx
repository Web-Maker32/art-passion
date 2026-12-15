"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { cn } from "cn";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { formatPrice } from "@/lib/format";
import type { ProductFilters } from "@/lib/product-filters";
import type { StoreCategory } from "@/lib/queries/categories";

const productTypes = [
  ["KIT", "Creative kits"],
  ["FELT_SET", "Felt sets"],
  ["GIFT_SET", "Gift sets"],
  ["HANDMADE", "Handmade"],
  ["SUPPLY", "Supplies"],
] as const;

const selectClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-foreground transition-colors duration-interaction ease-interaction focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** The toolbar sort dropdown (mobile and desktop). */
const toolbarControlClass =
  "border-input bg-background text-foreground duration-interaction ease-interaction focus-visible:outline-ring h-11 min-w-0 rounded-lg border px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

/** "Clear" next to Apply: an outlined secondary button with a 44px touch target. */
const clearButtonClass =
  "border-input bg-background text-foreground hover-fine:hover:border-brand-gold hover-fine:hover:bg-muted focus-visible:outline-ring duration-interaction ease-interaction inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-medium shadow-soft transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

/** Filter keys the panel owns. Sort is not one: it has its own toolbar dropdown. */
const FILTER_KEYS = ["category", "type", "minPrice", "maxPrice", "inStock"] as const;

/** Number input with an inline "Rs" prefix, 44px tall, focus ring on the field. */
function PriceField({
  label,
  name,
  defaultValue,
  placeholder,
}: {
  label: string;
  name: "minPrice" | "maxPrice";
  defaultValue: number | string;
  placeholder: string;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      <span className="border-input bg-background focus-within:outline-ring flex h-11 items-center rounded-lg border focus-within:outline-2 focus-within:outline-offset-2">
        <span aria-hidden="true" className="text-muted-foreground pl-3 text-sm">
          Rs
        </span>
        <input
          className="text-foreground h-full w-full min-w-0 bg-transparent px-2 outline-none"
          defaultValue={defaultValue}
          inputMode="numeric"
          min="0"
          name={name}
          placeholder={placeholder}
          type="number"
        />
      </span>
    </label>
  );
}

/**
 * Switch-styled checkbox (name="inStock" keeps the query string unchanged),
 * under an "Availability" caption so it lines up with the labelled fields.
 */
function InStockField({
  defaultChecked,
  className,
}: {
  defaultChecked: boolean;
  className?: string;
}) {
  return (
    <div className={cn("grid min-w-0 gap-1.5 text-sm font-medium", className)}>
      <span aria-hidden="true">Availability</span>
      <label className="relative flex h-11 cursor-pointer items-center gap-3 whitespace-nowrap">
        <input
          className="peer sr-only"
          defaultChecked={defaultChecked}
          name="inStock"
          type="checkbox"
        />
        <span
          aria-hidden="true"
          className="bg-muted-foreground/30 peer-checked:bg-brand peer-focus-visible:outline-ring duration-interaction h-6 w-11 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2"
        />
        <span
          aria-hidden="true"
          className="bg-brand-foreground duration-interaction pointer-events-none absolute top-1/2 left-1 size-4 -translate-y-1/2 rounded-full shadow transition-transform peer-checked:translate-x-5"
        />
        In stock only
      </label>
    </div>
  );
}

export function ProductFiltersPanel({
  categories,
  filters,
  lockedCategory,
  resultCount,
}: {
  categories: StoreCategory[];
  filters: ProductFilters;
  lockedCategory?: string;
  /** When provided, shown in the toolbar beside the sort dropdown. */
  resultCount?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  // Remount the forms when the URL changes, so Clear and removed chips also
  // reset the fields (they are uncontrolled).
  const formKey = searchParams.toString();

  function go(nextParams: URLSearchParams) {
    nextParams.delete("page");
    const query = nextParams.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    // Starts from the current URL, so the toolbar sort is kept.
    const nextParams = new URLSearchParams(searchParams.toString());

    for (const key of ["type", "minPrice", "maxPrice"]) {
      const value = String(formData.get(key) ?? "");
      if (value) nextParams.set(key, value);
      else nextParams.delete(key);
    }

    if (!lockedCategory) {
      const category = String(formData.get("category") ?? "");
      if (category) nextParams.set("category", category);
      else nextParams.delete("category");
    }

    if (formData.get("inStock") === "on") nextParams.set("inStock", "true");
    else nextParams.delete("inStock");

    setOpen(false);
    go(nextParams);
  }

  // Toolbar sort: applies on change, preserving every other param.
  function applySort(value: string) {
    const nextParams = new URLSearchParams(searchParams.toString());
    if (value) nextParams.set("sort", value);
    else nextParams.delete("sort");
    go(nextParams);
  }

  function removeFilter(key: string) {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete(key);
    go(nextParams);
  }

  /** Clears every filter (not the sort, and never a locked category page). */
  function clearAll() {
    const nextParams = new URLSearchParams(searchParams.toString());
    for (const key of FILTER_KEYS) nextParams.delete(key);
    setOpen(false);
    go(nextParams);
  }

  const activeFilters: { key: string; label: string }[] = [];
  if (!lockedCategory && filters.category) {
    const match = categories.find((c) => c.slug === filters.category);
    activeFilters.push({
      key: "category",
      label: match?.name ?? filters.category,
    });
  }
  if (filters.type) {
    const match = productTypes.find(([value]) => value === filters.type);
    activeFilters.push({ key: "type", label: match?.[1] ?? filters.type });
  }
  if (filters.minPrice !== undefined) {
    activeFilters.push({
      key: "minPrice",
      label: `From ${formatPrice(filters.minPrice)}`,
    });
  }
  if (filters.maxPrice !== undefined) {
    activeFilters.push({
      key: "maxPrice",
      label: `Up to ${formatPrice(filters.maxPrice)}`,
    });
  }
  if (filters.inStock) {
    activeFilters.push({ key: "inStock", label: "In stock" });
  }
  const activeCount = activeFilters.length;

  const sortSelect = (className: string) => (
    <select
      aria-label="Sort by"
      className={cn(toolbarControlClass, className)}
      defaultValue={filters.sort}
      key={filters.sort}
      onChange={(event) => applySort(event.target.value)}
    >
      <option value="newest">Newest</option>
      <option value="price-asc">Price: low to high</option>
      <option value="price-desc">Price: high to low</option>
    </select>
  );

  const resultLabel =
    resultCount === undefined
      ? null
      : `${resultCount} ${resultCount === 1 ? "piece" : "pieces"} to explore`;

  // The same fields in both forms; each form decides the grid around them.
  const fields = (
    <>
      {!lockedCategory && (
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Category
          <select
            className={selectClass}
            defaultValue={filters.category ?? ""}
            name="category"
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label
        className={cn(
          "grid min-w-0 gap-1.5 text-sm font-medium",
          // On a category page there is no Category field: let Product type
          // take the whole first row of the 2-column drawer.
          lockedCategory && "max-md:col-span-2",
        )}
      >
        Product type
        <select className={selectClass} defaultValue={filters.type ?? ""} name="type">
          <option value="">All types</option>
          {productTypes.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <PriceField
        defaultValue={filters.minPrice ?? ""}
        label="Min price"
        name="minPrice"
        placeholder="Min"
      />
      <PriceField
        defaultValue={filters.maxPrice ?? ""}
        label="Max price"
        name="maxPrice"
        placeholder="Max"
      />
    </>
  );

  return (
    <div>
      {/* Desktop (md+): fields in one row, Apply on its own row at the right. */}
      <form
        className={cn(
          "border-silver bg-card shadow-soft hidden gap-4 rounded-2xl border p-5 md:grid md:grid-cols-2",
          lockedCategory ? "lg:grid-cols-4" : "lg:grid-cols-5",
        )}
        key={`desktop-${formKey}`}
        onSubmit={applyFilters}
      >
        {fields}
        <InStockField defaultChecked={filters.inStock} />
        <div className="border-border col-span-full flex items-center justify-end gap-2 border-t pt-4">
          <button
            className={clearButtonClass}
            data-slot="button"
            onClick={clearAll}
            type="button"
          >
            Clear
          </button>
          <Button className="h-11 px-6" type="submit">
            Apply filters
          </Button>
        </div>
      </form>

      {/* Desktop toolbar: result count, and sorting in its own dropdown. */}
      <div className="my-5 hidden items-center justify-between gap-4 md:flex">
        {resultLabel ? (
          <p aria-live="polite" className="text-muted-foreground text-sm">
            {resultLabel}
          </p>
        ) : (
          <span />
        )}
        {sortSelect("w-56")}
      </div>

      {/* Mobile (below md) toolbar + drawer */}
      <Sheet onOpenChange={setOpen} open={open}>
        <div className="mb-5 md:hidden">
          {/* The count on its own line, then sort and Filters at half width
              each, both starting at the left edge under the count. */}
          <div className="grid gap-3">
            {resultLabel && (
              <p aria-live="polite" className="text-muted-foreground text-sm">
                {resultLabel}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              {sortSelect("w-full")}
              <SheetTrigger
                className="border-input bg-background text-foreground duration-interaction ease-interaction focus-visible:outline-ring inline-flex h-11 w-full min-w-0 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                render={<button type="button" />}
              >
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                Filters
                {activeCount > 0 && (
                  <span className="bg-brand text-brand-foreground inline-flex size-5 items-center justify-center rounded-full text-xs font-semibold">
                    {activeCount}
                  </span>
                )}
              </SheetTrigger>
            </div>
          </div>
          {activeCount > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {activeFilters.map((filter) => (
                <li key={filter.key}>
                  <button
                    className="border-silver bg-card text-foreground duration-interaction ease-interaction hover-fine:hover:border-brand-gold focus-visible:outline-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    onClick={() => removeFilter(filter.key)}
                    type="button"
                  >
                    {filter.label}
                    <X aria-hidden="true" className="size-4" />
                    <span className="sr-only">
                      Remove {filter.label} filter
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <SheetContent
          aria-label="Filters"
          // Full width on phones so the 2-column fields have room.
          className="bg-background flex flex-col data-[side=right]:w-full data-[side=right]:sm:max-w-md"
          side="right"
        >
          <SheetHeader className="border-border border-b pr-12">
            <SheetTitle className="font-brand-display text-xl">
              Filters
            </SheetTitle>
            <SheetDescription>
              Adjust price, type and availability.
            </SheetDescription>
          </SheetHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            key={`drawer-${formKey}`}
            onSubmit={applyFilters}
          >
            {/* 2 columns: Category + Product type, Min + Max price, then the
                toggle on its own row. */}
            <div className="scrollbar-brand grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-x-3 gap-y-5 overflow-y-auto px-4 py-4">
              {fields}
              <InStockField className="col-span-2" defaultChecked={filters.inStock} />
            </div>
            <SheetFooter className="border-border flex-row items-center gap-2 border-t">
              <button
                className={clearButtonClass}
                data-slot="button"
                onClick={clearAll}
                type="button"
              >
                Clear
              </button>
              <Button className="h-11 flex-1" type="submit">
                Apply filters
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
