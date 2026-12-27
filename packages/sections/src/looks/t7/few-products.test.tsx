// A new shop has no products, then one, then two. Every part of these looks
// has to stand then as well, and none may speak of products that are not
// there.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { t7Sections } from "./sections";

const SIZES = ["L", "3-4"];
const products = ["شال شيفون", "شال حرير", "نفنوف كتان", "قميص"].map(
  (name, i) =>
    ({
      id: `p${i}`,
      slug: `p${i}`,
      name,
      price: 10_000 + i * 9_000,
      image_url: `/${i}.jpg`,
      stock_quantity: 5,
      reserved_quantity: 0,
      options: [{ name: "المقاس", option_type: "size", values: SIZES }],
      variant_summary: SIZES.map((size) => ({ option_values: { المقاس: size }, available: 2, image_url: null })),
    }) as unknown as Product,
);

function draw(type: string, n: number, { locale = "ar", whatsapp = "07701234567" as string | null, product = undefined as Product | undefined } = {}): string {
  const section = t7Sections.find((s) => s.type === type) as AnySectionDefinition;
  const Section = section.render;
  const ctx = {
    tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: whatsapp },
    products: products.slice(0, n),
    product,
    categories: [],
    runtime: { locale, now: new Date("2026-12-25T09:00:00Z") },
  } as unknown as SectionRenderContext;
  return renderToStaticMarkup(<Section props={section.schema.parse(section.defaultProps)} ctx={ctx} />);
}

describe("a shop that has just opened", () => {
  it.each(t7Sections.map((s) => s.type))("%s stands with nothing, one, two and four products, in every language", (type) => {
    for (const n of [0, 1, 2, 4]) for (const locale of ["ar", "en", "ku"]) expect(draw(type, n, { locale })).not.toMatch(/undefined|NaN/);
  });

  it("the basket waits until there are two amounts to choose from", () => {
    expect(draw("price_baskets", 0)).toBe("");
    expect(draw("price_baskets", 1)).toBe("");
    expect(draw("price_baskets", 2)).toContain("قطعتين");
  });

  it("no part offers a chat that the shop has no number for", () => {
    for (const { type } of t7Sections) for (const n of [0, 4]) expect(draw(type, n, { whatsapp: null }), type).not.toContain("wa.me");
  });
});

describe("on a product's own page", () => {
  const [chiffon, , dress, shirt] = products;

  it("a part speaks about that product, or stays away", () => {
    expect(draw("hem_length", 4, { product: dress })).not.toBe("");
    expect(draw("hem_length", 4, { product: shirt })).toBe("");
    expect(draw("fabric_sheer", 4, { product: chiffon })).not.toBe("");
    expect(draw("fabric_sheer", 4, { product: shirt })).toBe("");
    const belt = { ...shirt, options: [], variant_summary: [] } as Product;
    for (const type of ["weight_size", "hand_spans"]) {
      expect(draw(type, 4, { product: shirt }), type).not.toBe("");
      expect(draw(type, 4, { product: belt }), type).toBe("");
    }
  });
});
