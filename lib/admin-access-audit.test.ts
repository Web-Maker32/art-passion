// @vitest-environment node
/**
 * Admin access audit. With no admin session:
 *  - every admin page and the panel layout redirects to /admin/login,
 *  - every admin server action returns the "sign in again" result,
 *  - the admin upload route answers 401,
 * and none of them reads or writes any data (the database and image storage
 * are traps that fail the test if touched). The real guards in
 * lib/admin-auth.ts run; only the session cookie reader is replaced.
 *
 * A scanning test at the end fails when a new admin page, layout, route or
 * action is added without a session check.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { touched } = vi.hoisted(() => ({ touched: [] as string[] }));

/** Any call on the returned object records the path and throws. */
function trap(name: string): unknown {
  return new Proxy(function () {}, {
    get(_target, key) {
      if (key === "then") return undefined; // not a promise
      return trap(`${name}.${String(key)}`);
    },
    apply() {
      touched.push(name);
      throw new Error(`Touched ${name} without an admin session`);
    },
  });
}

vi.mock("@/lib/db", () => ({ prisma: trap("prisma") }));
vi.mock("@/lib/storage", () => ({ storage: trap("storage") }));
vi.mock("@/lib/admin-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-session")>()),
  readAdminSession: vi.fn(async () => null),
}));

beforeEach(() => {
  touched.length = 0;
});

/** The URL a Next.js redirect error points at, or null. */
function redirectTarget(error: unknown): string | null {
  const digest = (error as { digest?: unknown })?.digest;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT")) {
    return null;
  }
  return digest.split(";")[2] ?? null;
}

async function expectSignInRedirect(run: () => Promise<unknown>) {
  let thrown: unknown = null;
  try {
    await run();
  } catch (error) {
    thrown = error;
  }
  expect(redirectTarget(thrown)).toBe("/admin/login");
  expect(touched).toEqual([]);
}

const params = <T,>(value: T) => Promise.resolve(value);
const noSearch = params({});

type PageModule = { default: (props: never) => Promise<unknown> };

const pages: Array<[string, () => Promise<PageModule>, object]> = [
  ["/admin (dashboard)", () => import("@/app/admin/(panel)/page"), { searchParams: noSearch }],
  ["/admin/orders", () => import("@/app/admin/(panel)/orders/page"), { searchParams: noSearch }],
  [
    "/admin/orders/[orderNumber]",
    () => import("@/app/admin/(panel)/orders/[orderNumber]/page"),
    { params: params({ orderNumber: "AP-2026-0001" }), searchParams: noSearch },
  ],
  [
    "/admin/orders/[orderNumber]/print",
    () => import("@/app/admin/(print)/orders/[orderNumber]/print/page"),
    { params: params({ orderNumber: "AP-2026-0001" }), searchParams: noSearch },
  ],
  ["/admin/products", () => import("@/app/admin/(panel)/products/page"), { searchParams: noSearch }],
  ["/admin/products/new", () => import("@/app/admin/(panel)/products/new/page"), { searchParams: noSearch }],
  [
    "/admin/products/[id]",
    () => import("@/app/admin/(panel)/products/[id]/page"),
    { params: params({ id: "product-1" }), searchParams: noSearch },
  ],
  ["/admin/categories", () => import("@/app/admin/(panel)/categories/page"), { searchParams: noSearch }],
  ["/admin/custom-options", () => import("@/app/admin/(panel)/custom-options/page"), {}],
  ["/admin/requests", () => import("@/app/admin/(panel)/requests/page"), { searchParams: noSearch }],
  [
    "/admin/requests/[id]",
    () => import("@/app/admin/(panel)/requests/[id]/page"),
    { params: params({ id: "request-1" }), searchParams: noSearch },
  ],
  ["admin panel layout", () => import("@/app/admin/(panel)/layout"), { children: null }],
];

describe("admin pages without a session", () => {
  it.each(pages)("%s redirects to sign-in and reads no data", async (_name, load, props) => {
    const page = (await load()).default;
    await expectSignInRedirect(() => page(props as never));
    // First import of a page module is slow under a full parallel run.
  }, 30_000);
});

const SIGN_IN_AGAIN = /sign in again/i;

type Action = (...args: never[]) => Promise<unknown>;

const actions: Array<[string, string, () => Promise<Record<string, unknown>>, unknown[]]> = [
  ["admin-orders", "markOrderPaid", () => import("@/actions/admin-orders"), [{ orderNumber: "AP-2026-0001" }]],
  ["admin-orders", "markOrderProcessing", () => import("@/actions/admin-orders"), [{ orderNumber: "AP-2026-0001" }]],
  ["admin-orders", "shipOrder", () => import("@/actions/admin-orders"), [{ orderNumber: "AP-2026-0001" }]],
  ["admin-orders", "markOrderDelivered", () => import("@/actions/admin-orders"), [{ orderNumber: "AP-2026-0001" }]],
  ["admin-orders", "cancelOrder", () => import("@/actions/admin-orders"), [{ orderNumber: "AP-2026-0001" }]],
  ["admin-products", "saveAdminProduct", () => import("@/actions/admin-products"), [{}]],
  ["admin-products", "archiveAdminProduct", () => import("@/actions/admin-products"), ["product-1"]],
  ["admin-products", "restoreAdminProduct", () => import("@/actions/admin-products"), ["product-1"]],
  ["admin-products", "deleteAdminProduct", () => import("@/actions/admin-products"), ["product-1"]],
  ["admin-products", "duplicateAdminProduct", () => import("@/actions/admin-products"), ["product-1"]],
  ["admin-products", "updateAdminVariantStock", () => import("@/actions/admin-products"), [{ variantId: "v1", stock: 3 }]],
  ["admin-categories", "createAdminCategory", () => import("@/actions/admin-categories"), [{ name: "Cards" }]],
  ["admin-categories", "renameAdminCategory", () => import("@/actions/admin-categories"), [{ id: "c1", name: "Cards" }]],
  ["admin-categories", "deleteAdminCategory", () => import("@/actions/admin-categories"), [{ id: "c1" }]],
  ["admin-custom-options", "createAdminCustomOption", () => import("@/actions/admin-custom-options"), [{ kind: "THEME", name: "Eid" }]],
  ["admin-custom-options", "renameAdminCustomOption", () => import("@/actions/admin-custom-options"), [{ id: "o1", name: "Eid" }]],
  ["admin-custom-options", "hideAdminCustomOption", () => import("@/actions/admin-custom-options"), [{ id: "o1", hidden: true }]],
  ["admin-custom-options", "moveAdminCustomOption", () => import("@/actions/admin-custom-options"), [{ id: "o1", direction: "up" }]],
  ["admin-custom-requests", "updateCustomRequestStatus", () => import("@/actions/admin-custom-requests"), [{ id: "r1", status: "CONTACTED" }]],
  ["admin-custom-requests", "deleteAdminCustomRequest", () => import("@/actions/admin-custom-requests"), [{ id: "r1" }]],
  ["admin-images", "setPrimaryProductImage", () => import("@/actions/admin-images"), [{ productId: "p1", imageId: "i1" }]],
  ["admin-images", "moveProductImage", () => import("@/actions/admin-images"), [{ productId: "p1", imageId: "i1", direction: "up" }]],
  ["admin-images", "updateProductImageAlt", () => import("@/actions/admin-images"), [{ productId: "p1", imageId: "i1", alt: "x" }]],
  ["admin-images", "deleteProductImage", () => import("@/actions/admin-images"), [{ productId: "p1", imageId: "i1" }]],
];

describe("admin server actions without a session", () => {
  it.each(actions)("%s.%s refuses and touches no data", async (_file, name, load, args) => {
    const action = (await load())[name] as Action;
    expect(typeof action).toBe("function");
    const result = await action(...(args as never[]));
    expect(result).toMatchObject({ success: false });
    expect(JSON.stringify(result)).toMatch(SIGN_IN_AGAIN);
    // Nothing but the refusal comes back: no records, ids or totals.
    expect(Object.keys(result as object).sort()).toEqual(
      expect.arrayContaining(["message", "success"]),
    );
    expect(Object.keys(result as object).length).toBeLessThanOrEqual(3);
    expect(touched).toEqual([]);
  });

  it("adminLogout sends a signed-out visitor to sign-in without changing anything", async () => {
    const { adminLogout } = await import("@/actions/admin-login");
    await expectSignInRedirect(() => adminLogout());
  });
});

describe("admin route handlers without a session", () => {
  it("POST /admin/api/images/upload answers 401 with no data", async () => {
    const { POST } = await import("@/app/admin/api/images/upload/route");
    const response = await POST(
      new Request("https://shop.test/admin/api/images/upload", {
        method: "POST",
        headers: { "x-admin-upload": "1" },
        body: new FormData(),
      }),
    );
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body).toMatchObject({ success: false, code: "unauthenticated" });
    expect(body).not.toHaveProperty("image");
    expect(body).not.toHaveProperty("images");
    expect(touched).toEqual([]);
  });
});

// --- Scanning guard --------------------------------------------------------

const root = process.cwd();

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const rel = (file: string) => path.relative(root, file).replaceAll("\\", "/");

/** Entry points that must stay public or carry no admin data. */
const PUBLIC_ADMIN_FILES = new Set([
  "app/admin/layout.tsx", // metadata only; wraps the sign-in page too
  "app/admin/login/page.tsx", // the sign-in page itself
]);

describe("every admin entry point checks the session (scan)", () => {
  it("covers each admin page, layout and route handler", () => {
    const files = walk(path.join(root, "app/admin"))
      .filter((file) => /[\\/](page|layout|route)\.tsx?$/.test(file))
      .map(rel)
      .filter((file) => !PUBLIC_ADMIN_FILES.has(file));
    expect(files.length).toBeGreaterThan(10);
    const unguarded = files.filter((file) => {
      const source = fs.readFileSync(path.join(root, file), "utf8");
      const guard = file.endsWith("route.ts") ? /assertAdmin\(\)/ : /requireAdmin\(\)/;
      return !guard.test(source);
    });
    expect(unguarded).toEqual([]);
  });

  it("is tested above for every admin page (no page left out of the audit)", () => {
    const pageFiles = walk(path.join(root, "app/admin"))
      .filter((file) => /[\\/](page|layout)\.tsx$/.test(file))
      .map(rel)
      .filter((file) => !PUBLIC_ADMIN_FILES.has(file));
    // Pages listed above + the panel layout.
    expect(pageFiles).toHaveLength(pages.length);
  });

  it("covers each exported admin server action", () => {
    const actionFiles = fs
      .readdirSync(path.join(root, "actions"))
      .filter((name) => /^admin-.*\.ts$/.test(name) && !name.endsWith(".test.ts"));
    const missing: string[] = [];
    const exported: string[] = [];
    for (const name of actionFiles) {
      const source = fs.readFileSync(path.join(root, "actions", name), "utf8");
      const starts = [...source.matchAll(/export async function (\w+)\s*\(/g)];
      starts.forEach((match, index) => {
        const fn = match[1]!;
        exported.push(fn);
        if (fn === "adminLogin") return; // public by design (rate limited)
        const end = starts[index + 1]?.index ?? source.length;
        const body = source.slice(match.index, end);
        if (!/assertAdmin\(\)/.test(body)) missing.push(`${name}:${fn}`);
      });
    }
    expect(missing).toEqual([]);
    // Every exported action except the sign-in itself is in the audit above.
    const audited = new Set([...actions.map(([, fn]) => fn), "adminLogout"]);
    expect(exported.filter((fn) => fn !== "adminLogin" && !audited.has(fn))).toEqual([]);
  });

  it("finds no server action outside actions/ that touches admin data unguarded", () => {
    const files = [...walk(path.join(root, "app")), ...walk(path.join(root, "lib")), ...walk(path.join(root, "components"))]
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
    const offenders = files.filter((file) => {
      const source = fs.readFileSync(file, "utf8");
      return /^["']use server["']/m.test(source) && /lib\/queries\/admin-|prisma\./.test(source) && !/assertAdmin\(\)|requireAdmin\(\)/.test(source);
    });
    expect(offenders.map(rel)).toEqual([]);
  });
});

describe("admin caching, indexing and the public sign-in", () => {
  it("sends no-store and noindex on every /admin response", () => {
    const config = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
    const block = config.slice(config.indexOf('source: "/admin/:path*"'));
    expect(block).toMatch(/key: "Cache-Control", value: "no-store"/);
    expect(block).toMatch(/key: "X-Robots-Tag", value: "noindex, nofollow"/);
  });

  it("keeps the sign-in page and its rate-limited action public", () => {
    const page = fs.readFileSync(path.join(root, "app/admin/login/page.tsx"), "utf8");
    expect(page).not.toMatch(/requireAdmin\(\)/);
    const login = fs.readFileSync(path.join(root, "actions/admin-login.ts"), "utf8");
    const body = login.slice(
      login.indexOf("export async function adminLogin"),
      login.indexOf("export async function adminLogout"),
    );
    expect(body).not.toMatch(/assertAdmin\(\)/);
    expect(body).toMatch(/consumeRateLimit\(/);
  });
});
