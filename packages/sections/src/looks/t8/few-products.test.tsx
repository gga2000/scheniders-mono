// A new shop has no products, then one, then two. Every part of these looks
// has to stand then as well, and none may speak of products that are not
// there.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { t8Looks } from "./index";
import { t8Sections } from "./sections";
import { SHELF_CSS } from "./shelf";
import { skinOf } from "./skin";

const NAMES = ["كفر سيليكون وردي", "لابتوب للدراسة", "سبيكر حفلات", "باور بانك 20000"];
const products = NAMES.map((name, i) => ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000 * (i + 1), image_url: `/${i}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product);

function draw(type: string, n: number, { locale = "ar", whatsapp = "07701234567" as string | null, props = {} as object } = {}): string {
  const section = t8Sections.find((s) => s.type === type) as AnySectionDefinition;
  const Section = section.render;
  const ctx = {
    tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: whatsapp },
    products: products.slice(0, n),
    product: products[0],
    categories: [],
    runtime: { locale, now: new Date("2026-12-25T09:00:00Z") },
  } as unknown as SectionRenderContext;
  return renderToStaticMarkup(<Section props={section.schema.parse({ ...(section.defaultProps as object), ...props })} ctx={ctx} />);
}

describe("a shop that has just opened", () => {
  it.each(t8Sections.map((s) => s.type))("%s stands with nothing, one, two and four products, in every language", (type) => {
    for (const n of [0, 1, 2, 4]) for (const locale of ["ar", "en", "ku"]) expect(draw(type, n, { locale })).not.toMatch(/undefined|NaN|Infinity/);
  });

  it("the note machine waits for something to sell", () => {
    expect(draw("feed_note", 0)).toBe("");
    expect(draw("feed_note", 1)).not.toBe("");
  });
});

describe("the sums on the notes", () => {
  it("are the shop's own, smallest first, each once", () => {
    const html = draw("feed_note", 4, { locale: "en", props: { sums: [30_000, 15_000, 30_000] } });
    expect(html).toContain("15,000");
    expect(html.indexOf("15,000")).toBeLessThan(html.indexOf("30,000"));
  });

  it("a row the shop has not filled yet is not a note of nothing", () => {
    expect(draw("feed_note", 4, { props: { sums: [0] } })).toBe(draw("feed_note", 4));
  });
});

describe("a product left alone in its row", () => {
  it("is on the shelf of every look, and every page carries its rules", () => {
    for (const grid of Object.values(t8Looks.grids ?? {})) expect(grid.gridClassName.split(" ")).toContain("t8-shelf");
    expect(skinOf("cover_spin", "0", 800)).toContain(SHELF_CSS);
  });

  it.each(Object.entries(t8Looks.grids ?? {}))("%s: has its photo first and its words last, which is how they come to stand side by side", (_id, { Card }) => {
    const html = renderToStaticMarkup(<Card product={products[0]} locale="ar" priority={false} lowStockThreshold={9} />);
    expect(html.startsWith("<article")).toBe(true);
    expect(html.indexOf("<img")).toBeGreaterThan(0);
    expect(html.indexOf("<img")).toBeLessThan(html.lastIndexOf(NAMES[0]));
    expect(html.lastIndexOf(NAMES[0])).toBeLessThan(html.lastIndexOf("باقي 5"));
  });
});
