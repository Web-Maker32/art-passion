import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { processCheckout, navigate } = vi.hoisted(() => ({
  processCheckout: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@/actions/checkout", () => ({ processCheckout }));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  } & Record<string, unknown>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { CheckoutForm } from "@/components/storefront/checkout-form";
import { formatPrice } from "@/lib/format";
import {
  CheckoutTotalAmount,
  CheckoutTotalRows,
  GiftWrapProvider,
} from "@/components/storefront/checkout-gift-wrap";

const idempotencyKey = "cd984417-bdb2-4e04-8c5e-9ac9c949d6d1";

function renderForm() {
  return render(
    <CheckoutForm
      giftWrapFee={100}
      idempotencyKey={idempotencyKey}
      whatsappHref="https://wa.me/923001234567"
      navigate={navigate}
    />,
  );
}

/**
 * Focuses each field with a real click and pastes its value. Pasting fires
 * the same input events as typing, once per field instead of once per
 * character, so the test stays well inside its time limit on a busy machine.
 */
async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>) {
  const fields: Array<[RegExp, string]> = [
    [/full name/i, "Test Customer"],
    [/mobile number/i, "03001234567"],
    [/delivery address/i, "House 1, Street 2"],
    [/city/i, "Lahore"],
    [/province/i, "Punjab"],
  ];
  for (const [label, value] of fields) {
    await user.click(screen.getByLabelText(label));
    await user.paste(value);
  }
  await user.click(screen.getByRole("checkbox", { name: /I agree to the/ }));
}

describe("CheckoutForm", () => {
  beforeEach(() => {
    processCheckout.mockReset();
    navigate.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("links the agreement to the terms and exchange policy pages", () => {
    renderForm();
    expect(screen.getByRole("link", { name: "Terms" })).toHaveAttribute(
      "href",
      "/terms",
    );
    expect(
      screen.getByRole("link", { name: "Exchange policy" }),
    ).toHaveAttribute("href", "/shipping-and-returns");
  });

  it("puts a logged-in customer's details in the server HTML, so fields never flash empty", () => {
    const prefill = {
      fullName: "Ayesha Khan",
      mobileNumber: "0300 1234567",
      email: "ayesha@example.com",
      deliveryAddress: "House 1, Street 2",
      city: "Lahore",
      province: "Punjab",
      postalCode: "54000",
    };
    const html = renderToString(
      <CheckoutForm
        giftWrapFee={100}
        idempotencyKey={idempotencyKey}
        navigate={navigate}
        prefill={prefill}
        whatsappHref="https://wa.me/923001234567"
      />,
    );
    for (const [field, value] of Object.entries(prefill)) {
      // The address is a textarea: its value is the element's text.
      expect(html).toContain(field === "deliveryAddress" ? `>${value}</textarea>` : `value="${value}"`);
    }
  });

  it("submits only once when the button is double-clicked", async () => {
    let resolveCheckout: (value: unknown) => void = () => undefined;
    processCheckout.mockReturnValue(
      new Promise((resolve) => {
        resolveCheckout = resolve;
      }),
    );

    // No timer pauses between typed actions: under a loaded full run the
    // default pauses pushed this test past the 5s limit.
    const user = userEvent.setup({ delay: null });
    renderForm();
    await fillRequiredFields(user);

    await user.dblClick(screen.getByRole("button", { name: /place order/i }));

    expect(processCheckout).toHaveBeenCalledTimes(1);
    // The pasted values passed validation and reached the server action.
    expect(processCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "Test Customer",
        mobileNumber: "+923001234567",
        deliveryAddress: "House 1, Street 2",
        city: "Lahore",
        province: "Punjab",
        termsAccepted: true,
      }),
    );

    const rawToken = "a".repeat(64);
    await act(async () => {
      resolveCheckout({
        success: true,
        orderNumber: "AP-2026-0001",
        accessToken: rawToken,
      });
    });

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        `/order/AP-2026-0001?token=${rawToken}`,
      ),
    );
  }, 15_000);

  it("redirects to the plain order URL for a duplicate submission", async () => {
    processCheckout.mockResolvedValue({
      success: false,
      message: "This checkout was already submitted.",
      orderNumber: "AP-2026-0001",
    });

    const user = userEvent.setup();
    renderForm();
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith("/order/AP-2026-0001"),
    );
  });

  it("shows server field errors without navigating", async () => {
    processCheckout.mockResolvedValue({
      success: false,
      message: "Check the highlighted fields and try again.",
      fieldErrors: { city: "Enter your city." },
    });

    const user = userEvent.setup();
    renderForm();
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));

    expect(await screen.findByText("Enter your city.")).toBeInTheDocument();
    expect(
      screen.getByText("Check the highlighted fields and try again."),
    ).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });
});

// formatPrice puts a non-breaking space after "Rs".
const GIFT_WRAP_LABEL = `Gift wrapping (${formatPrice(100)})`;

describe("gift wrapping at checkout", () => {
  beforeEach(() => {
    processCheckout.mockReset();
    processCheckout.mockReturnValue(new Promise(() => undefined));
  });

  afterEach(() => {
    cleanup();
  });

  function renderWithSummary() {
    return render(
      <GiftWrapProvider fee={100}>
        <CheckoutForm
          giftWrapFee={100}
          idempotencyKey={idempotencyKey}
          navigate={navigate}
          whatsappHref={null}
        />
        <p data-testid="heading-total">
          <CheckoutTotalAmount baseTotal={3350} />
        </p>
        <dl data-testid="summary">
          <CheckoutTotalRows baseTotal={3350} />
        </dl>
      </GiftWrapProvider>,
    );
  }

  it("offers an optional checkbox priced from the setting, unticked by default", () => {
    renderWithSummary();
    const box = screen.getByRole("checkbox", { name: GIFT_WRAP_LABEL });
    expect(box).not.toBeChecked();
    expect(screen.getByTestId("summary")).not.toHaveTextContent(
      "Gift wrapping",
    );
    expect(screen.getByTestId("summary")).toHaveTextContent("Rs 3,350");
  });

  it("updates both summary totals as soon as it is ticked or unticked", async () => {
    const user = userEvent.setup();
    renderWithSummary();
    const box = screen.getByRole("checkbox", { name: GIFT_WRAP_LABEL });

    await user.click(box);
    expect(screen.getByTestId("summary")).toHaveTextContent(
      "Gift wrappingRs 100",
    );
    expect(screen.getByTestId("summary")).toHaveTextContent("TotalRs 3,450");
    expect(screen.getByTestId("heading-total")).toHaveTextContent("Rs 3,450");

    await user.click(box);
    expect(screen.getByTestId("summary")).not.toHaveTextContent(
      "Gift wrapping",
    );
    expect(screen.getByTestId("heading-total")).toHaveTextContent("Rs 3,350");
  });

  it("sends only the choice and the gift message, never an amount", async () => {
    const user = userEvent.setup();
    renderWithSummary();
    await fillRequiredFields(user);
    await user.click(screen.getByRole("checkbox", { name: GIFT_WRAP_LABEL }));
    await user.click(screen.getByLabelText("Gift message"));
    await user.paste("Happy birthday!");
    await user.click(screen.getByRole("button", { name: /place order/i }));

    await waitFor(() => expect(processCheckout).toHaveBeenCalledTimes(1));
    const sent = processCheckout.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sent.giftWrap).toBe(true);
    expect(sent.giftNote).toBe("Happy birthday!");
    expect(Object.keys(sent).some((key) => /fee|total|price/i.test(key))).toBe(
      false,
    );
  });

  it("limits the gift message to 200 characters", () => {
    renderWithSummary();
    expect(screen.getByLabelText("Gift message")).toHaveAttribute(
      "maxLength",
      "200",
    );
  });
});
