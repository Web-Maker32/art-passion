## Done
- Phases 0 to 10, 10.5 and 11.4 to 11.7: full store, admin, emails, SEO, security, visual upgrade, WhatsApp, custom orders, gift wrap, order flow tests
- Privacy and exchange policies written

## Before launch (now)
1. Done: Policies: final text into lib/content/legal.ts, set approved, add publish date (re-approved 22 December 2026)
2. Done: Customer accounts (optional login, guest checkout kept, order history, account deletion)
3. Done: Admin redesign: dashboard with today's orders and pending payments, quick status buttons, WhatsApp customer button (no stock features)
4. Done: Cancel test orders, apply migrations, commit and push
5. Done: Change admin password (16 December 2026), deploy to Vercel, launch (live at art-passion.vercel.app on 20 December 2026)

## After launch
6. Done: Launch fixes, analytics, Google Search Console (22 December 2026)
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

## Customer accounts (roadmap item 2, started 2026-12-08; committed 0b7a1fe on 2026-12-15)

Plan (agreed with the owner):
- a. Data: separate Customer and CustomerPasswordReset tables, Order.customerId (nullable, old orders untouched). Migration created, not applied. New required env CUSTOMER_SESSION_SECRET (32+ chars, also on Vercel).
- b. Auth: bcrypt passwords, signed httpOnly cookie ap_customer_session (CUSTOMER_SESSION_DAYS, default 400 days; sessionVersion so log out and reset end every copy), rate limits on login, sign-up and reset (reset removed 21 December 2026). Admin login code untouched.
- c. Pages: /login, /signup, /forgot-password, /reset-password (both removed 21 December 2026), /account (Orders and Details), /account/orders/[orderNumber]. Header account menu.
- d. Checkout: guest checkout unchanged; logged-in checkout prefilled and the order linked to the account.
- e. Privacy policy: account cookie and account data wording from the owner; ownerApprovedPolicyText back to false until re-approved.
- Reset emails used Resend (removed 21 December 2026). With EMAIL_FROM on onboarding@resend.dev they only reach the Resend account owner, so a verified domain is needed before launch.
- Progress (2026-12-09): a–e built. Typecheck, lint and 1,112 tests pass. Browser-checked at 375px light and dark: login, sign-up, forgot and reset pages, header Log in icon, guest checkout hint, /account redirect to login. Logged-in account and order pages need the migration applied before they can be checked live. Not committed.
- f. Continue with Google (2026-12-09): arctic OAuth (PKCE + state), same customer session cookie. Matching verified Google email links to the existing account; an unproven old password is removed on linking. Google-only customers can set a password in My account. Migration 20261209000000_add_customer_google_login (not applied). GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET optional; button hidden without them. Typecheck, lint, 1,158 tests and build pass. Not committed.
- Committed and pushed in 0b7a1fe (2026-12-15). Account deletion added in the step 4 run below.

## Step 4 run (2026-12-16 to 2026-12-17)

- Policies: owner re-approved the account wording; ownerApprovedPolicyText is true, dated 16 December 2026. Launch checklist no longer flags the policies.
- Account deletion: "Delete my account" on /account (password re-entry, Google-only customers just confirm). Deletes the account, saved details, reset links and Google link; orders are kept and unlinked; logs out and shows /account-deleted. No migration needed. Policy says order records are kept for 6 months.
- Cleanup: removed unused lib/order.ts, lib/payments/ (manual provider), e2e audit scripts (audit, audit-lib, visual-spot) and the unused @dnd-kit packages; eslint and vitest ignore .claude/; .gitignore covers worktrees, Playwright output, logs, dumps and zips; .env.example lists ADMIN_PASSWORD (local only); old Claude worktree removed. OPERATIONS.md: deploys from master, the three new migrations listed, ADMIN_EMAIL added.
- Database: the live shop data is on the Neon branch "dev" (all 18 migrations applied, schema up to date). The 9 test orders AP-2026-0001 to 0009 were deleted there after a Neon backup branch (dev-backup-2026-12-17-before-test-order-delete); the next order is AP-2026-0010. The old "production" branch is empty and 6 migrations behind; do not deploy against it. Local development now uses the Neon branch "local". A pg_dump .sql backup of dev is still to do (pg_dump 18 not installed yet).
- New script: pnpm db:list-orders (read-only; reads the connection from the shell only).
- Checks: typecheck, lint (0 errors), 1,203 tests and build pass. Browser-checked on the local branch at 375px and desktop, light and dark: sign up, log in/out, /account orders and order page, logged-in checkout (prefilled), guest checkout, account deletion. Fixed squashed buttons on /account-deleted at 375px.

## Vercel toolbar fixes (2026-12-21)

- Accessibility: logo links named by their visible text; product card links named by the product; unique field ids via useId (checkout and payment-proof forms left as they were); role="status" on loading screens.
- Layout shift: removed app/loading.tsx (it painted a skeleton, then swapped in the header, gold bar and page); the gold bar renders once outside the header; login, signup and reset-password render a same-size placeholder while the request-time part loads; per-route loading.tsx for account, checkout, custom order, order, track order and admin. Google sign-in errors on /login now show below the form.
- Small fixes: phone menu title clears the X at 320–430px and Log in stays on one line; warning callout text at least 4.5:1 in light and dark; product share image is the first photo (Cloudinary 1200x630 JPEG) or the store image; home has og:url; safeNextPath refuses control characters ("/\t/evil.com").
- Header clicks: only the desktop links read the current path (header-nav-links.tsx), and the info pages moved from app/(info) into app/(shop), so every storefront page shares one header and footer instead of rebuilding them when moving between Shop and About. URLs unchanged. Local production build, warm clicks from tap to new page: median 201 ms before, 106 ms after.
- Unknown products: generateMetadata and the page call notFound(). The live site returns 404; a local `next start` returns 200 with noindex (documented Cache Components behaviour). The proxy lookup tried during this run was removed.
- Checks: typecheck, lint (0 errors, 1 known warning), full tests and build pass. Local production build: CLS 0.000 on home, a product page, /login, /login?error=google_failed and /signup; axe shows no serious issues on home, a product page and the phone menu at 320 and 375px (one moderate "region" note on the gold bar and WhatsApp button). Committed and pushed in b2c9f5f; live checks after deploy passed.

## Step 5: launch (2026-12-17 to 2026-12-21, live on 2026-12-20)

- Admin password changed by the owner on 16 December 2026.
- Database: the live shop uses the Neon branch "production" (the former "dev", now the default, all 18 migrations applied). The empty old branch is renamed "old-production-empty": delete it after 28 December 2026 (Neon may refuse while it is a parent branch). Backup: Neon branch "production-backup-2026-12-17". Local development uses the branch "local".
- Hosting: Vercel Pro, functions in Singapore (sin1). Environment variables set by the owner (secrets marked Sensitive).
- Live checks passed: admin locked, noindex on private pages, security headers, no new Sentry errors, missing products return 404. Owner hand tests passed on the live site: sign up, log out and in, forgot password, admin sign-in.
- Still open:
  - Resend domain: emails send from onboarding@resend.dev, so only the Resend account owner receives them. Customer emails need a verified domain (After launch item 9).
  - The shop stays on art-passion.vercel.app for now (owner's choice, 21 December 2026).
  - Forgot password was removed completely on 21 December 2026 at the owner's request (pages /forgot-password and /reset-password, reset actions, reset emails and their rate limit). The CustomerPasswordReset table is left in place (removing it needs a migration); account deletion still clears any old rows. Adding it back later needs a verified email domain.
  - Continue with Google: Google project and consent screen made; publishing and GOOGLE_CLIENT_ID/SECRET wait for a domain. The button stays hidden until then.
  - pg_dump .sql backup of the production branch (pg_dump not installed yet).
  - Product content: the shop has no products yet (the test product was deleted); add real products with photos. Rename the "felt hanging" category and check the Facebook link (it redirects to another page).

## Step 6: launch fixes, analytics, Search Console (2026-12-21)

- Part A (analytics): Vercel Web Analytics and Speed Insights added on shop pages only (not /admin), no cookies; URLs cleaned before sending (no query strings, no order numbers, admin pages dropped). Web Analytics is working (the owner's Vercel dashboard showed 1 visitor and 2 page views). Speed Insights: the live site sends its data and Vercel accepts it (HTTP 200); the owner has not confirmed its dashboard yet. Vercel Agent's PRs 4 and 5 to add analytics again were closed unmerged because the code was already there. Privacy policy: "Visitor statistics" line added under "Who we share it with", approved by the owner on 22 December 2026; ownerApprovedPolicyText is true.
- Part B (Search Console): GOOGLE_SITE_VERIFICATION setting adds Google's verification tag. It is set on Vercel and the tag was checked on the live site. The owner reports that the site is verified in Search Console and sitemap.xml is submitted (2026-12-22).
- Part C (launch fixes): delivery bar and WhatsApp button now sit in labelled landmarks; /account/orders pages send no referrer; Sentry: no unresolved issues in the last 7 days.
- Checks: full build, typecheck, lint (1 old warning) and all 1,250 tests pass on the owner's computer; an old flaky test (auth-pages-streaming) sometimes logs 4 "window is not defined" errors, on the original code too. Committed and pushed in 740c48e; live on Vercel.
- Item 6 done (2026-12-22).

## More customisation (2026-12-23)

- Part A (customise a product before adding it to the cart): built, reviewed, tested by the owner and committed on 2026-12-23. Not pushed.
  - Admin can turn on Customise per product (off by default): colours, items to swap or remove, extras with a price, and an optional short note.
  - Choices show in the cart, checkout, order pages, owner email, tracking (the note's words are hidden) and admin orders and print. The same choices raise the quantity; different choices are separate lines.
  - Prices are worked out on the server; choices and prices are copied onto the order. Approved exchange and privacy wording added; policy dated 23 December 2026. Lint (1 old warning), typecheck, all tests and build pass.
- Migration 20261222165842_add_product_customisation only adds to the database. Applied to the Neon branch "local" only; it must be applied to live before this code is pushed.
- Part B (richer Custom order page): built, reviewed, tested by the owner and committed on 2026-12-24. Not pushed.
  - The form has four steps (idea, details, extras, contact and summary). Only the product type, idea, name and mobile are required. Every choice shows in admin, the owner email and the WhatsApp text. No automatic price.
  - Admin has a "Custom order lists" page for product types, themes, colours and sizes.
  - New photos are private and open only in admin.
  - Checks: typecheck, lint (1 old warning) and all 1,453 tests pass.
- Migration 20261223120000_add_custom_request_details only adds to the database. Applied to the Neon branch "local" only; it must be applied to live before this code is pushed.
- Still to do:
  - When the owner says to start: back up live, apply both migrations to live, then push.
  - Do not run the script that locks older custom-order photos until the owner says OK (0 photos to lock on 2026-12-24).
