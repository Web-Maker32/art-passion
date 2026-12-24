import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * These forms submit through JavaScript. If someone submits before the page's
 * JavaScript has loaded, the browser falls back to the form's method; without
 * method="post" that is GET, which would put addresses, payment details or the
 * admin password in the page URL (and so in history, logs and referrers).
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}));
vi.mock("@/actions/checkout", () => ({ processCheckout: vi.fn() }));
vi.mock("@/actions/payment-proof", () => ({ submitPaymentProof: vi.fn() }));
vi.mock("@/actions/admin-login", () => ({ adminLogin: vi.fn() }));
vi.mock("@/actions/custom-request", () => ({ submitCustomRequest: vi.fn() }));

import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { CheckoutForm } from "@/components/storefront/checkout-form";
import { CustomOrderForm } from "@/components/storefront/custom-order-form";
import { PaymentProofForm } from "@/components/storefront/payment-proof-form";

const KEY = "4b0f1a4e-2a71-4a4e-9a35-8f0f6f7f1c11";

afterEach(() => {
  cleanup();
});

describe("forms with personal data never fall back to GET", () => {
  it.each([
    ["checkout", <CheckoutForm giftWrapFee={100} idempotencyKey={KEY} key="c" whatsappHref={null} />],
    [
      "payment proof",
      <PaymentProofForm
        canEdit
        hasReported={false}
        initialNote={null}
        initialTransactionId={null}
        key="p"
        orderNumber="AP-2026-0001"
        token={"a".repeat(64)}
      />,
    ],
    ["admin login", <AdminLoginForm key="a" />],
    ["custom order", <CustomOrderForm
        giftWrapFee={100}
        idempotencyKey={KEY}
        key="o"
        options={{ productTypes: [], themes: [], colours: [], sizes: [] }}
        products={[]}
      />],
  ])("%s form uses POST", (_name, element) => {
    const { container } = render(element);
    const forms = container.querySelectorAll("form");
    expect(forms.length).toBeGreaterThan(0);
    for (const form of forms) {
      expect(form.getAttribute("method")).toBe("post");
    }
  });
});
