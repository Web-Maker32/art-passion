// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function pageFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return pageFiles(full);
    return entry.name.endsWith(".tsx") && !entry.name.includes(".test.")
      ? [full]
      : [];
  });
}

describe("owner placeholders on storefront pages", () => {
  it("live in lib/content, so the admin launch checklist sees every one", () => {
    const roots = ["app/(info)", "app/(shop)"].map((dir) =>
      path.join(process.cwd(), dir),
    );
    const inline = roots
      .flatMap(pageFiles)
      .filter((file) => fs.readFileSync(file, "utf8").includes("TODO(owner)"))
      .map((file) => path.relative(process.cwd(), file));
    expect(inline).toEqual([]);
  });
});
