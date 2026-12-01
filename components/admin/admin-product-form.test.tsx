import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { saveAdminProduct, push, refresh } = vi.hoisted(() => ({
  saveAdminProduct: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/actions/admin-products", () => ({
  saveAdminProduct,
  archiveAdminProduct: vi.fn(),
  deleteAdminProduct: vi.fn(),
  duplicateAdminProduct: vi.fn(),
  restoreAdminProduct: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/components/admin/product-image-manager", () => ({
  ProductImageManager: () => null,
}));

import { AdminProductForm } from "@/components/admin/admin-product-form";
import type { AdminProductEdit } from "@/lib/queries/admin-products";

const categories = [{ id: "cat-1", name: "Kits", slug: "kits" }];

function existingProduct(variantId = "variant-1"): AdminProductEdit {
  return {
    id: "product-1",
    title: "Felt Rose Kit",
    slug: "felt-rose-kit",
    description: "A lovely handmade kit.",
    shortDescription: null,
    whatsIncluded: [],
    size: null,
    recommendedAge: null,
    safetyNote: null,
    categoryId: "cat-1",
    type: "KIT",
    status: "DRAFT",
    madeToOrder: false,
    leadTimeDays: 7,
    materials: [],
    tags: [],
    images: [],
    variants: [
      { id: variantId, label: "Small", price: 1800, stock: 5, sku: null },
    ],
  } as unknown as AdminProductEdit;
}

// Typing through the whole form is slow when the full suite runs in parallel.
describe("AdminProductForm", { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveAdminProduct.mockResolvedValue({
      success: true,
      message: "Product created.",
      productId: "product-1",
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("saves a new product with a newly added variant", async () => {
    const user = userEvent.setup();
    render(
      <AdminProductForm
        canDelete={false}
        categories={categories}
        orderedVariantIds={[]}
        product={null}
      />,
    );

    await user.type(screen.getByLabelText("Title"), "Felt Rose Kit");
    await user.type(
      screen.getByLabelText("Full description"),
      "A lovely handmade kit.",
    );
    await user.click(screen.getByRole("button", { name: "Add variant" }));
    await user.type(screen.getByLabelText("Label"), "Small");
    await user.clear(screen.getByLabelText("Price (Rs)"));
    await user.type(screen.getByLabelText("Price (Rs)"), "1800");
    await user.clear(screen.getByLabelText("Stock"));
    await user.type(screen.getByLabelText("Stock"), "3");
    await user.click(screen.getByRole("button", { name: "Create product" }));

    await waitFor(() => expect(saveAdminProduct).toHaveBeenCalledTimes(1));
    const [payload, productId] = saveAdminProduct.mock.calls[0];
    expect(productId).toBeUndefined();
    expect(payload.slug).toBe("felt-rose-kit");
    expect(payload.variants).toHaveLength(1);
    expect(payload.variants[0]).toMatchObject({
      label: "Small",
      price: 1800,
      stock: 3,
    });
    expect(payload.variants[0].variantId).toBeUndefined();
    expect(payload.variants[0].loadedStock).toBeUndefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("adds a variant to an existing product without changing the saved one", async () => {
    const user = userEvent.setup();
    render(
      <AdminProductForm
        canDelete
        categories={categories}
        orderedVariantIds={[]}
        product={existingProduct()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Add variant" }));
    await user.type(screen.getAllByLabelText("Label")[1], "Large");
    await user.clear(screen.getAllByLabelText("Price (Rs)")[1]);
    await user.type(screen.getAllByLabelText("Price (Rs)")[1], "2500");
    await user.clear(screen.getAllByLabelText("Stock")[1]);
    await user.type(screen.getAllByLabelText("Stock")[1], "2");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(saveAdminProduct).toHaveBeenCalledTimes(1));
    const [payload, productId] = saveAdminProduct.mock.calls[0];
    expect(productId).toBe("product-1");
    expect(payload.variants).toHaveLength(2);
    expect(payload.variants[0]).toMatchObject({
      variantId: "variant-1",
      label: "Small",
      price: 1800,
      stock: 5,
      loadedStock: 5,
    });
    expect(payload.variants[1]).toMatchObject({
      label: "Large",
      price: 2500,
      stock: 2,
    });
    expect(payload.variants[1].variantId).toBeUndefined();
    expect(payload.variants[1].loadedStock).toBeUndefined();
  });

  it("shows a message when only a hidden field is invalid", async () => {
    const user = userEvent.setup();
    render(
      <AdminProductForm
        canDelete
        categories={categories}
        orderedVariantIds={[]}
        product={existingProduct("x".repeat(129))}
      />,
    );

    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Not saved.");
    expect(alert).toHaveTextContent("Variant 1: This variant is not valid.");
    expect(saveAdminProduct).not.toHaveBeenCalled();
  });

  it("summarises visible errors and removes each one once it is fixed", async () => {
    const user = userEvent.setup();
    render(
      <AdminProductForm
        canDelete={false}
        categories={categories}
        orderedVariantIds={[]}
        product={null}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Add variant" }));
    await user.click(screen.getByRole("button", { name: "Create product" }));

    // Title, slug, description, variant label and variant price are invalid.
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Title is required.");
    expect(alert).toHaveTextContent("and 2 more");

    await user.type(screen.getByLabelText("Title"), "Felt Rose Kit");
    await waitFor(() =>
      expect(screen.getByRole("alert")).not.toHaveTextContent(
        "Title is required.",
      ),
    );
    expect(saveAdminProduct).not.toHaveBeenCalled();
  });
});
