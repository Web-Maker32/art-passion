## Done
- Phases 0 to 10, 10.5 and 11.4 to 11.7: full store, admin, emails, SEO, security, visual upgrade, WhatsApp, custom orders, gift wrap, order flow tests
- Privacy and exchange policies written

## Before launch (now)
1. Policies: final text into lib/content/legal.ts, set approved, add publish date
2. Customer accounts (optional login, guest checkout kept, order history)
3. Admin redesign: dashboard with today's orders and pending payments, quick status buttons, WhatsApp customer button (no stock features)
4. Cancel test orders, apply migrations, commit and push
5. Change admin password, deploy to Vercel, launch

## After launch
6. Launch fixes, analytics, Google Search Console
7. PostEx tracking link on orders, gift message at checkout
8. Craft ideas section
9. Domain-verified customer emails
10. Discount codes and sale pricing
11. Customer reviews
12. Product page upgrades, home page control from admin
13. AI features: smart search, shopping assistant, admin tools
14. Upkeep

## Run progress (2026-12-03)

- Part 1 (policy items): done. Typecheck, lint, test pass.
- Part 2 (custom order images): done. Migration 20261203000000_add_custom_request_images created, not applied. Typecheck, lint, test pass.
- Part 3 (admin redesign): done. Typecheck, lint, test pass.
- Final checks (typecheck, lint, test, build): done.

## Admin redesign run (2026-12-03)

- Part 1 (sign-in page): done. Typecheck, lint, test pass.
- Part 2 (sidebar and header): done. Typecheck, lint, test pass.
- Part 3 (pages): done. Typecheck, lint, test pass.
- Part 4 (polish): done. Typecheck, lint, test pass.
- Part 5 (accessibility): done. Typecheck, lint, test pass.
- Part 6 (admin login audit): done. Typecheck, lint, test pass.
- Final checks: done. Typecheck, lint, 999 tests and production build pass. Nothing committed; two migrations still unapplied.

## Gift wrapping on custom orders (2026-12-04)

- Earlier runs committed to master (PR #1); the owner has applied the earlier migrations.
- Gift wrapping on the custom order form: done. Typecheck, lint, 1030 tests and build pass. Migration 20261204000000_add_custom_request_gift_wrap is not applied yet. Not committed.

## Order confirmation and admin header fixes (2026-12-06)

- Fixes 1–5 (confirmation redirect, phone header, tablet breadcrumb, repeated transaction ID warning, double-click test timeout): in the working tree. Typecheck, lint, 1044 tests and build pass. Not committed.
- Live flow (e2e/order-flow.ts): order A, refresh, transaction ID cases and tracking pass. Order B at 375px, repeat ID, rate limit, admin warning and header screenshots are blocked: the only product (Felt Book) is out of stock after test order AP-2026-0003, and ADMIN_EMAIL/ADMIN_PASSWORD are not in the environment.

## Final policy text and policy page polish (2026-12-08)

- lib/content/legal.ts matches the owner's final "privacy and exchange policies" document; ownerApprovedPolicyText is true; dated 8 December 2026.
- Privacy, terms and shipping/exchanges pages share a new layout (components/content/policy-page.tsx): date under title, table of contents, contact card. Typecheck, lint and 1051 tests pass. Not committed.

## Customer accounts (roadmap item 2, started 2026-12-08)

Plan (agreed with the owner):
- a. Data: separate Customer and CustomerPasswordReset tables, Order.customerId (nullable, old orders untouched). Migration created, not applied. New required env CUSTOMER_SESSION_SECRET (32+ chars, also on Vercel).
- b. Auth: bcrypt passwords, signed httpOnly cookie ap_customer_session (CUSTOMER_SESSION_DAYS, default 400 days; sessionVersion so log out and reset end every copy), rate limits on login, sign-up and reset. Admin login code untouched.
- c. Pages: /login, /signup, /forgot-password, /reset-password, /account (Orders and Details), /account/orders/[orderNumber]. Header account menu.
- d. Checkout: guest checkout unchanged; logged-in checkout prefilled and the order linked to the account.
- e. Privacy policy: account cookie and account data wording from the owner; ownerApprovedPolicyText back to false until re-approved.
- Reset emails use Resend. With EMAIL_FROM on onboarding@resend.dev they only reach the Resend account owner, so a verified domain is needed before launch.
- Progress (2026-12-09): a–e built. Typecheck, lint and 1,112 tests pass. Browser-checked at 375px light and dark: login, sign-up, forgot and reset pages, header Log in icon, guest checkout hint, /account redirect to login. Logged-in account and order pages need the migration applied before they can be checked live. Not committed.
- f. Continue with Google (2026-12-09): arctic OAuth (PKCE + state), same customer session cookie. Matching verified Google email links to the existing account; an unproven old password is removed on linking. Google-only customers can set a password in My account. Migration 20261209000000_add_customer_google_login (not applied). GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET optional; button hidden without them. Typecheck, lint, 1,158 tests and build pass. Not committed.
