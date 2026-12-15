import type { CheckoutPrefill } from "@/components/storefront/checkout-form";
import { formatPakistaniMobile } from "@/lib/phone";

type SavedDetails = {
  name: string;
  email: string;
  phone: string | null;
  addressLine1: string | null;
  city: string | null;
  province: string | null;
  postalCode: string | null;
};

/** Checkout fields from a customer's saved details. Missing ones stay empty. */
export function checkoutPrefillFor(customer: SavedDetails): CheckoutPrefill {
  return {
    fullName: customer.name,
    // Shown the way customers type it (0300 1234567); checkout normalises it.
    mobileNumber: customer.phone ? formatPakistaniMobile(customer.phone) : "",
    email: customer.email,
    deliveryAddress: customer.addressLine1 ?? "",
    city: customer.city ?? "",
    province: customer.province ?? "",
    postalCode: customer.postalCode ?? "",
  };
}
