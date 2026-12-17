import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/actions/customer-account", () => ({ deleteCustomerAccount: vi.fn() }));

import { DeleteAccountForm } from "@/components/account/delete-account-form";

afterEach(cleanup);

describe("DeleteAccountForm dialog", () => {
  it("puts the safe button first: on top on phones, left on wider screens", async () => {
    const user = userEvent.setup();
    render(<DeleteAccountForm email="a@example.com" hasPassword />);
    await user.click(screen.getByRole("button", { name: "Delete my account" }));

    const dialog = within(await screen.findByRole("dialog"));
    const keep = dialog.getByRole("button", { name: "Keep my account" });
    const remove = dialog.getByRole("button", { name: "Delete my account" });
    expect(keep.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // A plain column on phones (not reversed), a row from the sm breakpoint.
    const footer = keep.closest('[data-slot="dialog-footer"]');
    expect(footer).toHaveClass("flex-col", "sm:flex-row");
    expect(footer).not.toHaveClass("flex-col-reverse");
  });
});
