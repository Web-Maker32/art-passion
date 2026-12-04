import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { actions, toast } = vi.hoisted(() => ({
  actions: {
    create: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
  },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/actions/admin-categories", () => ({
  createAdminCategory: actions.create,
  renameAdminCategory: actions.rename,
  deleteAdminCategory: actions.remove,
}));
vi.mock("sonner", () => ({ toast }));

import { CategoriesManager } from "@/components/admin/categories-manager";

const categories = [
  { id: "c1", name: "Wall art", slug: "wall-art", productCount: 0 },
  { id: "c2", name: "Play sets", slug: "play-sets", productCount: 3 },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("CategoriesManager", () => {
  it("shows a too-short name next to the field without calling the server", () => {
    render(<CategoriesManager categories={categories} />);
    fireEvent.change(screen.getByLabelText("New category"), {
      target: { value: "a" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add category" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Name must be at least 2 characters.",
    );
    expect(screen.getByLabelText("New category")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(actions.create).not.toHaveBeenCalled();
  });

  it("shows the server's save error next to the field", async () => {
    actions.create.mockResolvedValue({
      success: false,
      message: "A category with that name already exists.",
    });
    render(<CategoriesManager categories={categories} />);
    fireEvent.change(screen.getByLabelText("New category"), {
      target: { value: "Wall art" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add category" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A category with that name already exists.",
    );
  });

  it("shows a rename error under the name being edited", async () => {
    actions.rename.mockResolvedValue({
      success: false,
      message: "Use at least one letter or number in the name.",
    });
    render(<CategoriesManager categories={categories} />);
    fireEvent.click(screen.getByRole("button", { name: "Rename Wall art" }));
    const input = screen.getByLabelText("New name for Wall art");
    fireEvent.change(input, { target: { value: "!!" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Use at least one letter or number in the name.",
    );
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("asks before deleting, and deletes only after confirming", async () => {
    actions.remove.mockResolvedValue({
      success: true,
      message: "Category deleted.",
    });
    render(<CategoriesManager categories={categories} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Wall art" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Delete Wall art?");
    expect(actions.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete category" }));
    await waitFor(() =>
      expect(actions.remove).toHaveBeenCalledWith({ id: "c1" }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Category deleted."),
    );
  });

  it("keeps a category that products still use", async () => {
    render(<CategoriesManager categories={categories} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Play sets" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(
      "3 products still use this category. Move them to another category first",
    );
    expect(
      screen.getByRole("button", { name: "Delete category" }),
    ).toBeDisabled();
  });

  it("can be cancelled", async () => {
    render(<CategoriesManager categories={categories} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Wall art" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(actions.remove).not.toHaveBeenCalled();
  });
});
