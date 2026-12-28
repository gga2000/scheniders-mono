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

});

describe("a row just added in the editor", () => {
  // It is empty until the shop fills it, and the store shows nothing of it.
  const word = { ar: "كلمة" };
  it.each([
    ["cover_spin", "covers", { big_word_i18n: {}, image_url: "", tone: "pink", product_ids: [] }],
    ["phone_match", "phone_models", ""],
    ["laptop_open", "folders", { kind: "study", label_i18n: {}, product_ids: [] }],
    ["laptop_inside", "parts", { part: "shell", name_i18n: {}, text_i18n: {} }],
    ["sound_up", "bands", { kind: "quiet", word_i18n: {}, product_ids: [] }],
    ["how_long", "devices", { device: "fridge", name_i18n: {}, watts: 1 }],
    ["how_long", "devices", { device: "tv", name_i18n: word, watts: 1 }],
    ["how_long", "batteries", { kind: "bank", name_i18n: {}, wh: 1, max_watts: 1, product_ids: [] }],
    ["feed_note", "sums", 0],
  ])("%s: %s", (type, list, fresh) => {
    const own = (t8Sections.find((s) => s.type === type)?.defaultProps as Record<string, unknown[]>)[list].slice(0, 2);
    expect(draw(type, 4, { props: { [list]: [...own, fresh] } })).toBe(draw(type, 4, { props: { [list]: own } }));
  });
});

describe("a big shop", () => {
  // A home page loads 24 products, and 150 for a part that needs the whole shop.
  it.each(["cover_spin", "phone_match", "laptop_open", "sound_up", "quiet_street", "how_long", "feed_note"])("%s, which finds products by what they are, is given all of them", (type) => {
    expect(t8Sections.find((s) => s.type === type)?.needsFullCatalogue).toBe(true);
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
