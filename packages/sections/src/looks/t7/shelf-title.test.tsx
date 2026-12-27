// A category's page opens with the category's own name, whatever its length.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "../../_types";
import type { LookGrid } from "../types";
import { t7Looks } from "./index";

const draw = (grid: LookGrid, locale: string, category: object) => {
  const Head = grid.CategoryHead;
  return Head ? renderToStaticMarkup(<Head ctx={{ category, runtime: { locale } } as unknown as SectionRenderContext} count={3} />) : "";
};

/** The letters' size on a phone 390 wide, where the title is 88. */
function sizeOnPhone(html: string): number {
  const breaks = [...html.matchAll(/var\(--across\) \/ ([\d.]+)\), calc\(calc\(var\(--title\) \* ([\d.]+)\) \/ ([\d.]+)\)/g)];
  return Math.min(88, Math.max(...breaks.map(([, across, high, lines]) => Math.min(350 / Number(across), (88 * Number(high)) / Number(lines)))));
}

describe.each(Object.entries(t7Looks.grids))("%s", (_, grid) => {
  it("says the category in the shopper's language, under a way back to the whole shop", () => {
    const category = { name: "نفانيف", name_ar: "نفانيف", name_en: "Dresses", description: "طويلة وقصيرة" };
    expect(draw(grid, "ar", category)).toMatch(/href="[^"]*\/products".*كل المنتجات.*<h1[^>]*>نفانيف<\/h1>.*طويلة وقصيرة/s);
    expect(draw(grid, "en", category)).toMatch(/All products.*<h1[^>]*>Dresses<\/h1>/s);
    expect(draw(grid, "ku", { ...category, description: null })).toMatch(/هەموو بەرهەمەکان.*<h1[^>]*>نفانيف<\/h1><\/div>$/s);
  });

  it("writes a short name at the title's size and a long one smaller", () => {
    expect(sizeOnPhone(draw(grid, "ar", { name: "سهرة" }))).toBe(88);
    const long = sizeOnPhone(draw(grid, "ar", { name: "نفانيف سهرة طويلة للأعراس والمناسبات" }));
    expect(long).toBeLessThan(60);
    expect(long).toBeGreaterThan(24);
  });
});
