// =====================================================================
// The storefront wrappers paint the brand-kit ground
// =====================================================================
// `buildBrandKitVars` only DECLARES `--bk-*`; nothing consumes
// `--bk-surface` for the page unless the wrapper does, and globals.css gives
// `body` a font but no background. Without it a dark kit (Kinetic Ink,
// Chrome Night) renders its sections onto the browser's white, and every
// gap between sections blazes white. The section render guards cannot see
// this — they supply their own wrapper — so the wrappers are held here.
// =====================================================================

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { EMPTY_BRAND_KIT } from "@scheniders/shared";
import { storeRootProps } from "@/lib/store-root";

const APP = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(APP, rel), "utf8");

describe("page ground", () => {
  it("the page box paints --bk-surface with --bk-ink as the inherited colour", () => {
    const { style } = storeRootProps(EMPTY_BRAND_KIT, "ar");
    expect(style.backgroundColor).toBe("var(--bk-surface, #fff7ed)");
    expect(style.color).toBe("var(--bk-ink, #1a1a1a)");
  });

  it("the store and the editor's canvas are that same box, so both show one page", () => {
    expect(read("s/[tenant]/layout.tsx")).toMatch(/<div\s+\{\.\.\.root\}/);
    expect(read("s/[tenant]/layout.tsx")).toContain("const root = storeRootProps(");
    expect(read("../components/preview-brand-surface.tsx")).toMatch(/<div data-preview="true" \{\.\.\.root\}/);
    expect(read("%5Fpreview/[tenant]/[page_id]/page.tsx")).toContain("<PreviewBrandSurface");
  });

  it("the preview of a store from before the builder paints the ground too", () => {
    const src = read("%5Fpreview/[tenant]/[page_id]/page.tsx");
    expect(src).toContain('backgroundColor: "var(--bk-surface, #fff7ed)"');
    expect(src.match(/style=\{bkSurface\}/g)).toHaveLength(1);
    expect(src).not.toMatch(/style=\{bkVars\}/);
  });
});
