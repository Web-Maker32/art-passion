const events = {
  rate_limit_fallback: "Distributed rate limiting is unavailable; using the in-memory fallback.",
  checkout_failed: "Checkout failed.",
  cart_failed: "A cart operation failed.",
  admin_login_failed: "Admin sign-in failed.",
  notification_failed: "The owner notification could not be sent.",
  notification_disabled: "Owner email notifications are not configured.",
  sitemap_failed: "The sitemap could not be loaded.",
  upload_failed: "An image upload failed.",
  upload_cleanup_failed: "An uploaded image needs manual reconciliation.",
  product_delete_asset_cleanup_failed: "A deleted product's remote image needs manual reconciliation.",
  revalidation_failed: "Saved changes could not refresh the page cache.",
  health_failed: "The database health check failed.",
  payment_proof_failed: "Saving the customer's payment details failed.",
  track_order_failed: "The public order lookup failed.",
  custom_request_failed: "Saving a custom order request failed.",
  admin_request_failed: "An admin custom request update failed.",
  custom_request_image_delete_failed: "A custom request photo could not be deleted from storage; the request was kept.",
  custom_request_image_read_failed: "A custom request photo could not be opened for the admin.",
  custom_order_options_unavailable: "The custom order lists could not be loaded; the form asks for the customer's own words instead.",
  custom_request_count_unavailable: "The new custom request count is unavailable; the custom request table may be missing.",
  script_failed: "The maintenance command failed. Check its configuration.",
  script_complete: "The maintenance command completed.",
  script_started: "The maintenance command started.",
  customer_auth_failed: "A customer sign-in or sign-up failed.",
  customer_account_failed: "Saving a customer's account details failed.",
  customer_account_deleted: "A customer deleted their account.",
  customer_account_delete_failed: "Deleting a customer's account failed.",
  customer_google_failed: "A customer's Continue with Google sign-in failed.",
} as const;

type Event = keyof typeof events;

// Fixed messages only: no error objects, arbitrary metadata, identifiers or PII.
export const logger = {
  warn(event: Event): void { console.warn(events[event]); },
  error(event: Event): void { console.error(events[event]); },
  info(event: Event): void { console.info(events[event]); },
};
