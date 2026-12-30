// The parts that help a shopper find a product: where the store places them,
// and what counts as close to a search.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PageConfig, Product, SectionInstance } from "@scheniders/shared";
import "./index";
import { isAutoSection, withFindingSections, withOfferPicture } from "./default-pages";
import { nearMatches } from "./helpers/product-search";
import { ProductStrip } from "./helpers/product-strip";

const ON = { adsShelf: true, seenLately: true, moreProducts: true, questions: true };
const s = (type: string, enabled = true): SectionInstance => ({ id: type, type, enabled, base: {} });
const page = (page_id: PageConfig["page_id"], ...sections: SectionInstance[]): PageConfig => ({ page_id, sections }) as PageConfig;
const types = (p: PageConfig) => p.sections.map((x) => x.type);

describe("withFindingSections", () => {
  it("puts both home shelves right under the opening", () => {
    const out = withFindingSections(page("home", s("announcement_bar"), s("hero_image"), s("product_grid")), ON);
    expect(types(out)).toEqual(["announcement_bar", "hero_image", "ad_products", "seen_lately", "product_grid"]);
    expect(out.sections.filter(isAutoSection).map((x) => x.type)).toEqual(["ad_products", "seen_lately"]);
  });
  it("puts questions before the related products and the seen ones above the sticky bar", () => {
    const out = withFindingSections(page("product", s("pdp_buy_box"), s("pdp_related_products"), s("sticky_cta_bar")), ON);
    expect(types(out)).toEqual(["pdp_buy_box", "product_questions", "pdp_related_products", "seen_lately", "sticky_cta_bar"]);
  });
  it("ends a product page with one small row of other products, then the seen ones", () => {
    const out = withFindingSections(page("product", s("pdp_buy_box"), s("sticky_cta_bar")), ON);
    expect(types(out)).toEqual(["pdp_buy_box", "product_questions", "pdp_related_products", "seen_lately", "sticky_cta_bar"]);
    expect(out.sections[2].base).toMatchObject({ layout: "row", heading_i18n: { ar: "شوف هم" } });
  });
  it("adds no second row under a product grid, only where the grid is hidden", () => {
    const withGrid = (shown: boolean) => types(withFindingSections(page("product", s("pdp_buy_box"), s("product_grid", shown)), ON));
    expect(withGrid(true)).not.toContain("pdp_related_products");
    expect(withGrid(false)).toContain("pdp_related_products");
  });
  it("leaves a section the merchant placed or hid where it is", () => {
    const own = page("home", s("hero_image"), s("product_grid"), s("ad_products", false), s("seen_lately"));
    expect(types(withFindingSections(own, ON))).toEqual(types(own));
  });
  it("adds nothing when switched off, or to an empty page", () => {
    const off = { adsShelf: false, seenLately: false, moreProducts: false, questions: false };
    expect(types(withFindingSections(page("home", s("hero_image")), off))).toEqual(["hero_image"]);
    expect(types(withFindingSections(page("home"), ON))).toEqual([]);
  });
});

describe("nearMatches", () => {
  const p = (id: string, name: string) => ({ id, name }) as unknown as Product;
  const shop = [p("1", "ساعة جلد"), p("2", "بيرسيفيرون"), p("3", "عطر العود")];
  it("finds a name spelled another way", () => {
    expect(nearMatches(shop, "برسفرون", 4)).toMatchObject({ close: true, products: [{ id: "2" }] });
  });
  it("finds products that hold one of the words", () => {
    expect(nearMatches(shop, "ساعة ذهب", 4)).toMatchObject({ close: true, products: [{ id: "1" }] });
  });
  it("says so when nothing is close", () => {
    expect(nearMatches(shop, "zzzz", 2)).toMatchObject({ close: false, products: [{ id: "1" }, { id: "2" }] });
  });
});

describe("ProductStrip", () => {
  // The clamped element itself takes the name's direction. With a <bdi> inside
  // it the cut lands on the wrong side and eats the first word of a long name.
  it("keeps a name with a Latin word in its own order: «دعاسات جلد 5D», not «5 دعاسات جلدD»", () => {
    const mats = { id: "1", slug: "mats", name: "دعاسات جلد 5D", price: 85_000 } as unknown as Product;
    for (const products of [[mats], [mats, { ...mats, id: "2" }]]) {
      expect(renderToStaticMarkup(<ProductStrip products={products} locale="ar" />)).toMatch(/<span dir="auto" class="line-clamp-\d[^>]*>دعاسات جلد 5D<\/span>/);
    }
  });
});

describe("withOfferPicture", () => {
  const offer = { id: "b1", product_ids: ["p1", "p2"], kind: "fixed" as const, value: 8000, image_url: "https://x.example/both.jpg" };
  const own = page("product", s("pdp_buy_box"), s("accordion_richtext"), s("pdp_related_products"), s("sticky_cta_bar"));
  const placed = (p: PageConfig, bundles = [offer], productId: string | undefined = "p1") => types(withOfferPicture(p, bundles, productId));

  it("shows an offer that has a picture before the other products, or above the sticky bar", () => {
    expect(placed(own)).toEqual(["pdp_buy_box", "accordion_richtext", "product_bundles", "pdp_related_products", "sticky_cta_bar"]);
    expect(placed(page("product", s("pdp_buy_box"), s("sticky_cta_bar")))).toEqual(["pdp_buy_box", "product_bundles", "sticky_cta_bar"]);
  });
  it("adds nothing without a picture, for another product, for an offer that is off, or beside the merchant's own section", () => {
    expect(placed(own, [{ ...offer, image_url: "" }])).toEqual(types(own));
    expect(placed(own, [offer], "p9")).toEqual(types(own));
    expect(placed(own, [{ ...offer, enabled: false } as typeof offer])).toEqual(types(own));
    const hidden = page("product", s("pdp_buy_box"), s("product_bundles", false));
    expect(placed(hidden)).toEqual(types(hidden));
  });
});
