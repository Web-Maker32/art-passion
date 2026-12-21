/**
 * Live order-flow check against a running dev server (http://localhost:3000).
 *
 *   pnpm exec tsx --env-file-if-exists=.env.local e2e/order-flow.ts
 *
 * Goes through the app's own pages only (no direct database access). It
 * places two TEST orders ("TEST ORDER - delete" in the notes), which lower the
 * product's stock until the owner cancels them in the admin.
 *
 * Checks: the confirmation page opens after "Place order" (on a throttled
 * connection, after a refresh and from a revisited /checkout), transaction ID
 * validation (valid, empty, short, long, odd characters, repeat, rate limit),
 * the tracking page, a 375px phone run, the admin duplicate-ID warning and the
 * admin header at 375, 393, 440 and 768px.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";

const baseURL = "http://localhost:3000";
const out = path.resolve("e2e/artifacts/order-flow");
mkdirSync(out, { recursive: true });

type Evidence = Record<string, unknown>;
const evidence: Evidence = { startedAt: new Date().toISOString() };
const checks: Array<{ check: string; pass: boolean; detail: string }> = [];

function record(check: string, pass: boolean, detail: string): void {
  checks.push({ check, pass, detail });
  console.info(`${pass ? "PASS" : "FAIL"}  ${check}: ${detail}`);
}

function save(): void {
  writeFileSync(path.join(out, "order-flow.json"), JSON.stringify({ ...evidence, checks }, null, 2));
}

type StorageState = Awaited<ReturnType<BrowserContext["storageState"]>>;

/**
 * Every context must come from here: tsx/esbuild wraps named functions inside
 * page.evaluate callbacks in __name(...), which only exists in Node, so the
 * page needs this shim or evaluate throws "__name is not defined".
 */
async function contextFor(browser: Browser, width: number, options: { height?: number; storageState?: StorageState } = {}): Promise<BrowserContext> {
  const phone = width <= 440;
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height: options.height ?? (phone ? 800 : 900) },
    hasTouch: phone,
    isMobile: phone,
    storageState: options.storageState,
  });
  await context.addInitScript({ content: "globalThis.__name = (target, value) => Object.defineProperty(target, 'name', { value, configurable: true });" });
  return context;
}

async function noSidewaysScroll(page: Page): Promise<{ ok: boolean; scrollWidth: number; clientWidth: number }> {
  const size = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  return { ok: size.scrollWidth <= size.clientWidth, ...size };
}

async function findStockedProduct(page: Page): Promise<string> {
  await page.goto("/products", { waitUntil: "networkidle" });
  const links = [...new Set(await page.locator("a[href^='/products/']").evaluateAll((items) => items.map((item) => item.getAttribute("href") ?? "").filter(Boolean)))];
  for (const link of links.slice(0, 20)) {
    await page.goto(link, { waitUntil: "networkidle" });
    const body = await page.locator("body").innerText();
    const add = page.getByRole("button", { name: "Add to cart" }).first();
    if (body.includes("Made to order:") || !(await add.count()) || (await add.isDisabled())) continue;
    return link;
  }
  throw new Error("No stocked product with an enabled Add to cart button");
}

async function addToCart(page: Page, productRoute: string): Promise<void> {
  await page.goto(productRoute, { waitUntil: "networkidle" });
  // Wait for the server action itself, not Sentry's /monitoring tunnel.
  const response = page.waitForResponse((item) => item.request().method() === "POST" && Boolean(item.request().headers()["next-action"]), { timeout: 30_000 });
  await page.getByRole("button", { name: "Add to cart" }).first().click();
  await response;
  await page.waitForLoadState("networkidle");
}

async function fillCheckout(page: Page): Promise<void> {
  await page.goto("/checkout", { waitUntil: "networkidle" });
  if (!page.url().includes("/checkout")) throw new Error(`/checkout went to ${page.url()} with a full cart`);
  const form = await page.locator("#fullName").waitFor({ timeout: 60_000 }).then(() => true, () => false);
  if (!form) {
    await page.screenshot({ path: path.join(out, "checkout-missing-form.png"), fullPage: true });
    throw new Error(`Checkout form missing at ${page.url()}: ${(await page.locator("main").innerText()).slice(0, 300)}`);
  }
  await page.locator("#fullName").fill("Audit Test");
  await page.locator("#mobileNumber").fill("03001234567");
  await page.locator("#deliveryAddress").fill("Audit Test Address");
  await page.locator("#city").fill("Lahore");
  await page.locator("#province").fill("Punjab");
  await page.locator("#orderNotes").fill("TEST ORDER - delete");
  await page.getByRole("checkbox", { name: /terms|agree/i }).click();
}

/** Clicks Place order and returns every URL the tab visited until the order page. */
async function placeOrder(page: Page, throttle: boolean): Promise<{ orderNumber: string; visited: string[]; ms: number }> {
  const visited: string[] = [];
  const onNavigate = (frame: { url(): string; parentFrame(): unknown }) => {
    if (!frame.parentFrame()) visited.push(new URL(frame.url()).pathname);
  };
  page.on("framenavigated", onNavigate);
  const cdp = throttle ? await page.context().newCDPSession(page) : null;
  if (cdp) {
    await cdp.send("Network.enable");
    // Roughly a weak 3G link: 1.5s round trips, 40 KB/s down, 20 KB/s up.
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 1500, downloadThroughput: 40 * 1024, uploadThroughput: 20 * 1024 });
  }
  const started = Date.now();
  const button = page.getByRole("button", { name: "Place order" });
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await page.waitForURL(/\/order\/AP-/, { timeout: 120_000 });
  await page.getByRole("heading", { name: /Thank you/ }).waitFor({ timeout: 120_000 });
  const ms = Date.now() - started;
  if (cdp) {
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await cdp.detach();
  }
  page.off("framenavigated", onNavigate);
  return { orderNumber: decodeURIComponent(new URL(page.url()).pathname.split("/").pop() ?? ""), visited, ms };
}

async function submitTransactionId(page: Page, value: string): Promise<{ message: string; fieldValue: string; saved: boolean }> {
  const update = page.getByRole("button", { name: "Update payment details" });
  if (await update.count()) await update.click();
  const field = page.locator("#transaction-id");
  await field.fill(value);
  const fieldValue = await field.inputValue();
  // Wait for the server action's own response. Reading the page alone is not
  // enough: in update mode the form already shows the "received" text, so a
  // text check passes before the action has answered.
  const response = page.waitForResponse((item) => item.request().method() === "POST" && Boolean(item.request().headers()["next-action"]), { timeout: 30_000 });
  await page.getByRole("button", { name: "Submit payment details" }).click();
  await response;
  // Then wait for React to render the result: the button stops being busy
  // (error shown) or the form is replaced by the saved panel.
  await page.waitForFunction(() => {
    const busy = Array.from(document.querySelectorAll("button")).some((item) => item.getAttribute("aria-busy") === "true" || /Sending/.test(item.textContent ?? ""));
    return !busy && Boolean(document.querySelector("#transaction-id-error, form [role='alert']") || !document.querySelector("#transaction-id"));
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(300);
  const saved = (await page.getByRole("button", { name: "Update payment details" }).count()) > 0;
  const errorText = (await page.locator("#transaction-id-error").count()) ? await page.locator("#transaction-id-error").innerText() : "";
  const alert = await page.locator("form [role='alert'], form .text-destructive").allInnerTexts().catch(() => []);
  return { message: (errorText || alert.join(" ") || (saved ? "saved" : "")).trim(), fieldValue, saved };
}

async function track(page: Page, orderNumber: string, phone: string): Promise<{ message: string; body: string }> {
  await page.goto("/track-order", { waitUntil: "networkidle" });
  // The form's ids come from useId(), so select by name and data attribute.
  await page.locator('input[name="orderNumber"]').fill(orderNumber);
  await page.locator('input[name="phone"]').fill(phone);
  await page.getByRole("button", { name: "Track my order" }).click();
  await page.waitForFunction(() => {
    const text = document.querySelector("[data-track-order-message]")?.textContent ?? "";
    return text.length > 0 && !text.includes("Checking");
  }, undefined, { timeout: 20_000 });
  return { message: (await page.locator("[data-track-order-message]").innerText()).trim(), body: await page.locator("body").innerText() };
}

async function loginAdmin(page: Page): Promise<boolean> {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return false;
  await page.goto("/admin/login", { waitUntil: "networkidle" });
  await page.locator("#admin-email").fill(email);
  await page.locator("#admin-password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/admin", { timeout: 30_000 });
  return true;
}

/** Measures the admin header controls at the current width. */
async function measureHeader(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector("header");
    if (!header) return null;
    const visible = (element: Element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    };
    const named = (name: RegExp) =>
      Array.from(header.querySelectorAll<HTMLElement>("a,button,summary")).filter((element) => visible(element) && name.test(element.getAttribute("aria-label") ?? element.textContent ?? ""));
    const controls = {
      menu: named(/^Open menu$/),
      search: named(/^Search orders$/),
      newProduct: named(/New product/),
      bell: named(/^Notifications/),
      account: named(/^Account$/),
    };
    const rects = Object.fromEntries(Object.entries(controls).map(([key, list]) => {
      const rect = list[0]?.getBoundingClientRect();
      return [key, rect ? { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) } : null];
    }));
    const boxes = Object.entries(controls).flatMap(([key, list]) => list.slice(0, 1).map((element) => ({ key, rect: element.getBoundingClientRect() })));
    const crumbNav = header.querySelector("nav[aria-label='Breadcrumb']");
    if (crumbNav && visible(crumbNav)) boxes.push({ key: "breadcrumb", rect: crumbNav.getBoundingClientRect() });
    const overlaps: string[] = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]!.rect;
        const b = boxes[j]!.rect;
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) overlaps.push(`${boxes[i]!.key}/${boxes[j]!.key}`);
      }
    }
    const crumbs = crumbNav ? Array.from(crumbNav.querySelectorAll("li")).filter(visible) : [];
    const crumbOverlaps: string[] = [];
    for (let i = 1; i < crumbs.length; i += 1) {
      if (crumbs[i - 1]!.getBoundingClientRect().right > crumbs[i]!.getBoundingClientRect().left + 0.5) crumbOverlaps.push(`${i - 1}/${i}`);
    }
    const current = crumbNav?.querySelector("[aria-current='page']") as HTMLElement | null;
    const newProductLink = controls.newProduct[0];
    return {
      rects,
      tooSmall: Object.entries(rects).filter(([, rect]) => rect && (rect.w < 40 || rect.h < 40)).map(([key]) => key),
      missing: Object.entries(rects).filter(([key, rect]) => !rect && key !== "menu" && key !== "search").map(([key]) => key),
      newProductCount: controls.newProduct.length,
      newProductName: newProductLink?.getAttribute("aria-label") ?? newProductLink?.textContent ?? "",
      newProductTextVisible: Boolean(newProductLink && Array.from(newProductLink.querySelectorAll("span")).some((span) => visible(span) && /New product/.test(span.textContent ?? ""))),
      overlaps,
      crumbOverlaps,
      visibleCrumbs: crumbs.map((item) => item.textContent?.trim()),
      currentCrumbTruncated: current ? current.scrollWidth > current.clientWidth : false,
      currentCrumbEllipsis: current ? getComputedStyle(current).textOverflow === "ellipsis" : false,
      searchFieldVisible: Boolean(document.querySelector("#admin-header-search-input") && visible(document.querySelector("#admin-header-search-input")!)),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });
}

/** Screenshots and measures the admin header on one order page at phone and tablet widths. */
async function runHeader(browser: Browser, storage: StorageState, orderNumber: string): Promise<void> {
  const headerResults: Evidence[] = [];
  for (const width of [375, 393, 440, 768]) {
    const context = await contextFor(browser, width, { height: 800, storageState: storage });
    const page = await context.newPage();
    await page.goto(`/admin/orders/${orderNumber}`, { waitUntil: "networkidle" });
    const measured = await measureHeader(page);
    // The order page has several <header> elements; the admin bar is the page banner.
    await page.getByRole("banner").screenshot({ path: path.join(out, `admin-header-${width}.png`) });
    headerResults.push({ width, ...measured });
    if (measured) {
      const phoneWidth = width < 640;
      const newProductOk = measured.newProductCount === 1 && measured.newProductName.trim() === "New product" && measured.newProductTextVisible === !phoneWidth;
      const pass = newProductOk && measured.tooSmall.length === 0 && measured.missing.length === 0 && measured.overlaps.length === 0 && measured.crumbOverlaps.length === 0 && measured.scrollWidth <= measured.clientWidth && (width >= 1024 || !measured.searchFieldVisible);
      record(`${width <= 440 ? "2" : "3"}. Admin header at ${width}px`, pass, `new product controls ${measured.newProductCount} (text ${measured.newProductTextVisible ? "shown" : "hidden"}); small ${JSON.stringify(measured.tooSmall)}; overlaps ${JSON.stringify([...measured.overlaps, ...measured.crumbOverlaps])}; crumbs ${JSON.stringify(measured.visibleCrumbs)}${measured.currentCrumbTruncated ? " (ellipsis)" : ""}; search field ${measured.searchFieldVisible ? "shown" : "behind icon"}; scroll ${measured.scrollWidth}/${measured.clientWidth}; sizes ${JSON.stringify(measured.rects)}`);
    } else record(`Admin header at ${width}px`, false, "header not found");
    await context.close();
  }
  evidence.header = headerResults;
}

async function main(): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  const headerOnly = process.argv.find((item) => item.startsWith("--header-only="))?.split("=")[1];
  if (headerOnly) {
    try {
      const context = await contextFor(browser, 1440);
      const page = await context.newPage();
      if (!(await loginAdmin(page))) record("Admin checks", false, "ADMIN_EMAIL/ADMIN_PASSWORD not in the environment");
      else {
        const storage = await context.storageState();
        await context.close();
        await runHeader(browser, storage, headerOnly);
      }
    } catch (error) {
      evidence.error = error instanceof Error ? error.message.slice(0, 500) : "unknown";
      process.exitCode = 1;
    } finally {
      writeFileSync(path.join(out, "header.json"), JSON.stringify({ ...evidence, checks }, null, 2));
      await browser.close();
    }
    return;
  }
  try {
    // ---- Order A: desktop, throttled connection ---------------------------
    const guestContext = await contextFor(browser, 1280);
    const guest = await guestContext.newPage();
    const productRoute = await findStockedProduct(guest);
    evidence.product = productRoute;
    await addToCart(guest, productRoute);
    await fillCheckout(guest);
    const a = await placeOrder(guest, true);
    evidence.orderA = { orderNumber: a.orderNumber, visited: a.visited, ms: a.ms };
    record("1. Confirmation opens after Place order (slow connection)", /^AP-\d{4}-\d{4,}$/.test(a.orderNumber) && !a.visited.includes("/cart"), `landed on /order/${a.orderNumber} in ${(a.ms / 1000).toFixed(1)}s; tab visited ${a.visited.join(" > ")}`);
    await guest.screenshot({ path: path.join(out, "order-a-confirmation.png") });
    save();

    await guest.reload({ waitUntil: "networkidle" });
    const reloadOk = (await guest.getByRole("heading", { name: /Thank you/ }).count()) > 0;
    record("1. Confirmation survives a refresh", reloadOk, `after reload: ${new URL(guest.url()).pathname}`);
    const plain = await guest.goto(`/order/${a.orderNumber}`, { waitUntil: "networkidle" });
    record("1. Order page opens without ?token (access cookie)", (plain?.status() ?? 0) === 200 && (await guest.getByRole("heading", { name: /Thank you/ }).count()) > 0, `status ${plain?.status()}`);
    // The redirect is streamed (200 first, then the browser moves), so wait for it.
    await guest.goto("/checkout", { waitUntil: "networkidle" });
    await guest.waitForURL((url) => url.pathname !== "/checkout", { timeout: 20_000 }).catch(() => undefined);
    record("1. Revisiting /checkout with an empty cart opens the order", new URL(guest.url()).pathname === `/order/${a.orderNumber}`, `went to ${new URL(guest.url()).pathname}`);
    const stranger = await browser.newContext({ baseURL });
    const strangerPage = await stranger.newPage();
    await strangerPage.goto(`/order/${a.orderNumber}`, { waitUntil: "networkidle" });
    record("1. Another browser cannot open the order without the token", (await strangerPage.getByRole("heading", { name: /Thank you/ }).count()) === 0, (await strangerPage.locator("h1").first().innerText()).trim());
    await strangerPage.goto("/checkout", { waitUntil: "networkidle" });
    await strangerPage.waitForURL((url) => url.pathname !== "/checkout", { timeout: 20_000 }).catch(() => undefined);
    record("1. Another browser's empty /checkout still goes to /cart", new URL(strangerPage.url()).pathname === "/cart", new URL(strangerPage.url()).pathname);
    await stranger.close();
    save();

    // ---- Transaction ID cases on order A --------------------------------
    await guest.goto(`/order/${a.orderNumber}`, { waitUntil: "networkidle" });
    const empty = await submitTransactionId(guest, "");
    record("4. Transaction ID empty is rejected", !empty.saved && empty.message.length > 0, empty.message);
    const short = await submitTransactionId(guest, "AB12");
    record("4. Transaction ID too short is rejected", !short.saved && short.message.length > 0, short.message);
    const longValue = "A1".repeat(25); // 50 characters
    const longField = guest.locator("#transaction-id");
    const update = guest.getByRole("button", { name: "Update payment details" });
    if (await update.count()) await update.click();
    await longField.fill(longValue);
    const longKept = (await longField.inputValue()).length;
    record("4. Transaction ID too long is capped by the field", longKept <= 40, `typed 50, field kept ${longKept} (server limit 40 is covered by unit tests)`);
    const odd = await submitTransactionId(guest, "TX-12#$%;<b>");
    record("4. Transaction ID with odd characters is rejected", !odd.saved && odd.message.length > 0, odd.message);
    const valid = await submitTransactionId(guest, "TEST123456");
    record("4. Valid transaction ID is saved", valid.saved, valid.message);
    evidence.transactionIdA = { empty, short, longKept, odd, valid };
    save();

    // ---- Order B: 375px phone, same transaction ID ----------------------
    const phoneContext = await contextFor(browser, 375);
    const phone = await phoneContext.newPage();
    // Order A may have sold the last one, so look for stock again.
    const phoneProduct = await findStockedProduct(phone);
    evidence.productB = phoneProduct;
    await addToCart(phone, phoneProduct);
    await phone.goto("/cart", { waitUntil: "networkidle" });
    const cartScroll = await noSidewaysScroll(phone);
    await fillCheckout(phone);
    const checkoutScroll = await noSidewaysScroll(phone);
    await phone.screenshot({ path: path.join(out, "phone-375-checkout.png"), fullPage: true });
    const b = await placeOrder(phone, false);
    const orderScroll = await noSidewaysScroll(phone);
    await phone.screenshot({ path: path.join(out, "phone-375-confirmation.png"), fullPage: true });
    evidence.orderB = { orderNumber: b.orderNumber, visited: b.visited };
    record("1. Confirmation opens at 375px", !b.visited.includes("/cart") && /^AP-/.test(b.orderNumber), `/order/${b.orderNumber}; visited ${b.visited.join(" > ")}`);
    record("375px: no sideways scroll on cart, checkout, confirmation", cartScroll.ok && checkoutScroll.ok && orderScroll.ok, `cart ${cartScroll.scrollWidth}/${cartScroll.clientWidth}, checkout ${checkoutScroll.scrollWidth}/${checkoutScroll.clientWidth}, order ${orderScroll.scrollWidth}/${orderScroll.clientWidth}`);
    const repeat = await submitTransactionId(phone, "TEST123456");
    record("4. Repeated transaction ID is accepted (not blocked)", repeat.saved, repeat.message);
    const limited = await submitTransactionId(phone, "TEST654321");
    record("4. Sixth payment submission in 10 min is rate limited", !limited.saved && /Too many attempts/i.test(limited.message), limited.message);
    evidence.transactionIdB = { repeat, limited };
    save();

    // ---- Tracking page --------------------------------------------------
    const right = await track(phone, a.orderNumber, "03001234567");
    const trackScroll = await noSidewaysScroll(phone);
    await phone.screenshot({ path: path.join(out, "phone-375-track.png"), fullPage: true });
    const wrong = await track(phone, a.orderNumber, "03009999999");
    const unknown = await track(phone, "AP-2026-999999", "03009999999");
    record("Tracking: right phone shows the status", /pending|waiting|received|status/i.test(right.message) && !/could not find|no order/i.test(right.message), right.message);
    record("Tracking: wrong phone and unknown order give the same message", wrong.message === unknown.message, wrong.message);
    record("Tracking: private details hidden", !["Audit Test", "Audit Test Address"].some((value) => right.body.includes(value)), "name and address not shown");
    record("375px: no sideways scroll on tracking page", trackScroll.ok, `${trackScroll.scrollWidth}/${trackScroll.clientWidth}`);
    await guestContext.close();
    await phoneContext.close();
    save();

    // ---- Admin: duplicate warning and header -----------------------------
    const adminContext = await contextFor(browser, 1440);
    const admin = await adminContext.newPage();
    if (!(await loginAdmin(admin))) {
      record("Admin checks", false, "ADMIN_EMAIL/ADMIN_PASSWORD not in the environment; admin checks skipped");
      return;
    }
    await admin.goto(`/admin/orders/${b.orderNumber}`, { waitUntil: "networkidle" });
    const warning = admin.getByRole("alert").filter({ hasText: "transaction ID was also used" });
    const warningShown = (await warning.count()) > 0;
    const warningLink = warningShown ? await warning.getByRole("link", { name: a.orderNumber }).getAttribute("href") : null;
    record("4. Admin order shows the repeated-ID warning with a link", warningShown && warningLink === `/admin/orders/${a.orderNumber}`, `warning ${warningShown ? "shown" : "missing"}; link ${warningLink}`);
    if (warningShown) await warning.screenshot({ path: path.join(out, "admin-duplicate-warning.png") });
    const storage = await adminContext.storageState();
    await adminContext.close();

    await runHeader(browser, storage, b.orderNumber);
  } catch (error) {
    evidence.error = error instanceof Error ? error.message.slice(0, 500) : "unknown";
    console.error(`order flow stopped: ${evidence.error}`);
    process.exitCode = 1;
  } finally {
    save();
    await browser.close();
  }
}

void main();
