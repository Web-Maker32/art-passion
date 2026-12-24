import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { actions, toast } = vi.hoisted(() => ({
  actions: { create: vi.fn(), rename: vi.fn(), hide: vi.fn(), move: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/actions/admin-custom-options", () => ({
  createAdminCustomOption: actions.create,
  renameAdminCustomOption: actions.rename,
  hideAdminCustomOption: actions.hide,
  moveAdminCustomOption: actions.move,
}));
vi.mock("sonner", () => ({ toast }));

import { CustomOptionsManager } from "@/components/admin/custom-options-manager";

const lists = {
  PRODUCT_TYPE: [],
  THEME: [
    { id: "t1", name: "Birthday", hidden: false },
    { id: "t2", name: "Eid", hidden: true },
  ],
  COLOUR: [],
  SIZE: [],
};

const button = (name: string) => screen.getByRole("button", { name });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = (label: string) =>
  fireEvent.submit(screen.getByLabelText(label).closest("form")!);

beforeEach(() => {
  vi.resetAllMocks();
  for (const action of Object.values(actions)) {
    action.mockResolvedValue({ success: true, message: "Saved." });
  }
  render(<CustomOptionsManager lists={lists} />);
});

afterEach(() => {
  cleanup();
});

describe("CustomOptionsManager", () => {
  it("adds a name to its own list and clears the field", async () => {
    type("Add a theme", "Animals");
    submit("Add a theme");

    await waitFor(() =>
      expect(screen.getByLabelText("Add a theme")).toHaveValue(""),
    );
    expect(actions.create).toHaveBeenCalledExactlyOnceWith({
      kind: "THEME",
      name: "Animals",
    });
    expect(toast.success).toHaveBeenCalledWith("Saved.");
  });

  it("keeps the typed name and shows the error when adding fails", async () => {
    actions.create.mockResolvedValue({ success: false, message: "Name taken." });
    type("Add a theme", "eid");
    submit("Add a theme");

    expect(await screen.findByRole("alert")).toHaveTextContent("Name taken.");
    const input = screen.getByLabelText("Add a theme");
    expect(input).toHaveValue("eid");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("keeps the typed name when the connection drops", async () => {
    actions.create.mockRejectedValue(new Error("offline"));
    type("Add a theme", "Animals");
    submit("Add a theme");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The change could not be saved. Check your connection.",
    );
    expect(screen.getByLabelText("Add a theme")).toHaveValue("Animals");
  });

  it("renames an option, closes the field and returns focus to the row", async () => {
    fireEvent.click(button("Rename Birthday"));
    type("New name for Birthday", "Birthdays");
    fireEvent.click(button("Save"));

    await waitFor(() =>
      expect(screen.queryByLabelText("New name for Birthday")).toBeNull(),
    );
    expect(actions.rename).toHaveBeenCalledExactlyOnceWith({
      id: "t1",
      name: "Birthdays",
    });
    await waitFor(() => expect(button("Rename Birthday")).toHaveFocus());
  });

  it("keeps the new name in the field when renaming fails", async () => {
    actions.rename.mockResolvedValue({ success: false, message: "Name taken." });
    fireEvent.click(button("Rename Birthday"));
    type("New name for Birthday", "Eid");
    fireEvent.click(button("Save"));

    expect(await screen.findByRole("alert")).toHaveTextContent("Name taken.");
    expect(screen.getByLabelText("New name for Birthday")).toHaveValue("Eid");
  });

  it.each([
    ["Hide Birthday", "hide", { id: "t1", hidden: true }],
    ["Show Eid", "hide", { id: "t2", hidden: false }],
    ["Move Birthday down", "move", { id: "t1", direction: "down" }],
    ["Move Eid up", "move", { id: "t2", direction: "up" }],
  ] as const)("%s sends the right change", async (name, action, input) => {
    fireEvent.click(button(name));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Saved."));
    expect(actions[action]).toHaveBeenCalledExactlyOnceWith(input);
  });

  it("does not offer a move past either end", () => {
    // These buttons stay focusable, so they are not natively disabled.
    for (const name of ["Move Birthday up", "Move Eid down"]) {
      expect(button(name)).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(button(name));
    }
    expect(actions.move).not.toHaveBeenCalled();
  });
});
