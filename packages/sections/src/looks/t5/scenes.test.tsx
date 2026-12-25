// These scenes count for the shopper: kilos on a bar, days in a bag, the
// width of a watch. What they count is read off what the merchant wrote, and
// a product that says nothing is never guessed at.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { nightAt } from "./dial/watch.client";
import { caseWidth, frameNumbers, kilosOf, weightsOf } from "./facts";
import { kilosOn } from "./iron/bar.client";
import { daysOf } from "./paw/walk.client";
import { t5Sections } from "./sections";

const product = (name: string, more: Partial<Product> = {}, i = 0) =>
  ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000, image_url: `/${i}.jpg`, stock_quantity: 5, reserved_quantity: 0, ...more }) as unknown as Product;
/** A product with one fact on it, as a merchant writes it. */
const says = (title: string, body: string, name = "منتج") => product(name, { feature_cards: [{ title, body }] } as Partial<Product>);

const NAMES = ["ساعة جلد 40 ملم", "نظارة شمسية 52-18-145", "أكل بزازين 2 كغم", "قرص حديد 20 كغم"];

function draw(type: string, { n = 4, locale = "ar", categories = [] as { id: string }[] } = {}): string {
  const section = t5Sections.find((s) => s.type === type) as AnySectionDefinition;
  const Section = section.render;
  const products = NAMES.map((name, i) => product(name, {}, i));
  const ctx = {
    tenant: { id: "t1", slug: "shop", business_name: "متجر", contact_phone: "07701234567" },
    products: products.slice(0, n),
    categories,
    category_product_ids: Object.fromEntries(categories.map((c, i) => [c.id, [`p${i}`]])),
    runtime: { locale, now: new Date("2026-12-25T09:00:00Z") },
  } as unknown as SectionRenderContext;
  return renderToStaticMarkup(<Section props={section.schema.parse(section.defaultProps)} ctx={ctx} />);
}

describe("a shop that has just opened", () => {
  it.each(t5Sections.map((s) => s.type))("%s stands with nothing, one, two and four products, in every language", (type) => {
    for (const n of [0, 1, 2, 4]) for (const locale of ["ar", "en", "ku"]) expect(draw(type, { n, locale })).not.toMatch(/undefined|NaN/);
  });
});

describe("what is read off a product", () => {
  it("the width of a watch's case, and not the width of its strap", () => {
    expect(caseWidth(says("قطر العلبة", "٤٠ ملم"), "ar")).toBe(40);
    expect(caseWidth(says("Case", "41.6"), "en")).toBe(42);
    expect(caseWidth(product("ساعة جلد 38 ملم"), "ar")).toBe(38);
    expect(caseWidth(says("عرض السير", "20 ملم"), "ar")).toBeNull();
    expect(caseWidth(product("ساعة موديل 40"), "ar")).toBeNull();
  });

  it("the three numbers printed inside a pair of glasses", () => {
    expect(frameNumbers(says("المقاس", "52-18-145"), "ar")).toEqual({ lens: 52, bridge: 18, arm: 145 });
    expect(frameNumbers(says("Lens width", "54 mm"), "en")).toEqual({ lens: 54 });
    expect(frameNumbers(product("نظارة 2026"), "ar")).toBeNull();
  });

  it("a weight in kilos or in grams, and each size at its own price", () => {
    expect(kilosOf(product("قرص 2.5 كيلو"), "ar")).toBe(2.5);
    expect(kilosOf(says("الوزن", "400 غرام"), "ar")).toBe(0.4);
    expect(kilosOf(product("قرص حديد"), "ar")).toBeNull();
    const sizes = [{ name: "2 كغم", price: 9_000 }, { name: "10 كغم", price: 32_000 }];
    expect(weightsOf(product("أكل بزازين", { variants: sizes } as Partial<Product>), "ar")).toEqual([
      { kilos: 2, price: 9_000 },
      { kilos: 10, price: 32_000 },
    ]);
  });
});

describe("what the scenes count", () => {
  it("each plate goes on both sides of the bar", () => {
    expect([0, 1, 3].map((loaded) => kilosOn(20, [20, 10, 5], loaded))).toEqual([20, 60, 90]);
  });

  it("a bigger bag lasts longer, a bigger animal eats more", () => {
    expect(daysOf(2, 4, 1.2)).toBe(30);
    expect(daysOf(10, 4, 1.2)).toBeGreaterThan(daysOf(2, 4, 1.2));
    expect(daysOf(2, 8, 1.2)).toBeLessThan(daysOf(2, 4, 1.2));
    expect(daysOf(0.05, 50, 1.6)).toBe(1);
  });

  it("the watch glows at night and not at noon", () => {
    expect([12 * 60, 23 * 60, 26 * 60].map(nightAt)).toEqual([0, 1, 1]);
  });
});

describe("the pets' doors", () => {
  const category = (id: string, name: string, image_url: string) => ({ id, slug: id, name, image_url });

  it("lay a name over our own animals only: a merchant's photo stays clear of it", () => {
    const html = draw("pet_doors", {
      categories: [category("cats", "بزازين", "/example-products/looks/t5_paw/cat.webp"), category("toys", "ألعاب", "https://shop.example.com/toys.jpg")],
    });
    expect(html.match(/<li[^>]*>/g)?.map((li) => li.includes("data-animal"))).toEqual([true, false]);
  });
});
