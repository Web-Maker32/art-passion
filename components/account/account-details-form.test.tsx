import { renderToString } from "react-dom/server";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/actions/customer-account", () => ({ saveCustomerDetails: vi.fn() }));

import { AccountDetailsForm } from "@/components/account/account-details-form";

afterEach(cleanup);

const initial = {
  name: "Ayesha Khan",
  phone: "0300 1234567",
  addressLine1: "House 1, Street 2",
  city: "Lahore",
  province: "Punjab",
  postalCode: "54000",
};

describe("AccountDetailsForm", () => {
  it("puts the saved details in the server HTML, so fields never flash empty", () => {
    // react-hook-form only fills registered inputs after the page loads; the
    // server markup must already carry the values.
    const html = renderToString(<AccountDetailsForm email="a@example.com" initial={initial} />);
    for (const value of Object.values(initial)) {
      expect(html).toContain(`value="${value}"`);
    }
  });

  it("shows the saved details once loaded, with nothing to save yet", () => {
    render(<AccountDetailsForm email="a@example.com" initial={initial} />);
    expect(screen.getByLabelText("Name")).toHaveValue("Ayesha Khan");
    expect(screen.getByLabelText("City")).toHaveValue("Lahore");
    expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
  });
});
