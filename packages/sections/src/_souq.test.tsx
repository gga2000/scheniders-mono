// The Souq pieces: the catalogue card, the catalogue grid's in-stock chip
// and page-level search, the live search bar, the cart bar, the finder's
// invite card and its one-line reason, and the spec tiles.
// (Static markup only; this package has no DOM library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseProductAttributeDefs, resolveProductAttributes } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { CatalogCard } from "./helpers/catalog-card";
import { finderReasons } from "./helpers/finder-reasons";
import product_grid from "./product_grid";
import product_finder from "./product_finder";
import product_attributes from "./product_attributes";
import search_bar_live from "./search_bar_live";
import cart_bar from "./cart_bar";
import category_grid from "./category_grid";
import pdp_info_block from "./pdp_info_block";
import pdp_gallery from "./pdp_gallery";
import brand_story from "./brand_story";
import faq_contact_split from "./faq_contact_split";
import { pageNeedsProductAttributes } from "./index";
import type { SectionRenderContext } from "./_types";
import type { Category, Product } from "./types";

const DEFS = parseProductAttributeDefs([
  {
    id: "d1", key: "connector", kind: "enum", display_order: 0,
    name_i18n: { ar: "المنفذ", en: "Connector" },
    options: [
      { value: "usb_c", label_i18n: { ar: "تايب سي", en: "USB-C" } },
      { value: "lightning", label_i18n: { ar: "لايتننك", en: "Lightning" } },
    ],
  },
  {
    id: "d2", key: "battery", kind: "range", display_order: 1,
    name_i18n: { ar: "البطارية", en: "Battery" },
    range_min: 0, range_max: 60, unit_i18n: { ar: "ساعة", en: "hours" },
  },
  { id: "d3", key: "wireless", kind: "boolean", display_order: 2, name_i18n: { ar: "لاسلكي" } },
]);

function product(
  id: string,
  over: Partial<Product> = {},
  values: Record<string, unknown> = {},
): Product {
  return {
    id,
    name: `منتج ${id}`,
    price: 25000,
    stock_quantity: 10,
    reserved_quantity: 0,
    is_archived: false,
    attributes: resolveProductAttributes(
      DEFS,
      Object.entries(values).map(([key, value]) => ({
        product_id: id,
        attribute_def_id: DEFS.find((d) => d.key === key)?.id ?? `missing:${key}`,
        value,
      })),
    ),
    ...over,
  };
}

const runtime = {
  page_id: "home" as const,
  breakpoint: "mobile" as const,
  locale: "ar" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-11-29T00:00:00Z"),
};

function ctxWith(over: Partial<SectionRenderContext> = {}): SectionRenderContext {
  return {
    tenant: { id: "t1", business_name: "متجر" } as never,
    runtime,
    products: [],
    categories: [],
    ...over,
  } as SectionRenderContext;
}

function wrap(node: React.ReactElement): string {
  return renderToStaticMarkup(React.createElement(StoreBaseProvider, { base: "", children: node }));
}

function renderSection<P>(
  def: { render: (a: { props: P; ctx: SectionRenderContext }) => React.ReactNode },
  props: P,
  ctx: Partial<SectionRenderContext> = {},
): string {
  return wrap(React.createElement(def.render as React.FC<{ props: P; ctx: SectionRenderContext }>, { props, ctx: ctxWith(ctx) }));
}

const card = (p: Product, extra: Partial<React.ComponentProps<typeof CatalogCard>> = {}) =>
  wrap(React.createElement(CatalogCard, { product: p, locale: "ar", ...extra }));

describe("catalog card", () => {
  it("shows the add button for a product in stock, with no stock tag", () => {
    const html = card(product("a"), { lowStockThreshold: 3 });
    expect(html).toContain("data-catalog-add");
    expect(html).not.toContain("data-stock-tag");
  });

  it("says how many are left only at or under the threshold, from real stock", () => {
    const html = card(product("a", { stock_quantity: 5, reserved_quantity: 3 }), { lowStockThreshold: 3 });
    expect(html).toContain('data-stock-tag="low"');
    expect(html).toContain("باقي 2");
  });

  it("a sold-out product says so and cannot be added", () => {
    const html = card(product("a", { stock_quantity: 2, reserved_quantity: 2 }), { lowStockThreshold: 3 });
    expect(html).toContain('data-stock-tag="sold_out"');
    expect(html).toContain("خلص");
    expect(html).not.toContain("data-catalog-add");
  });

  it("a product sold by variant opens its page instead of adding blind", () => {
    const html = card(product("a", { sold_by_variant: true }));
    expect(html).not.toContain("data-catalog-add");
    expect(html).toContain("اختار");
  });

  it("strikes the old price beside the price on a real saving, and only then", () => {
    const html = card(product("a", { compare_at_price: 30000 }));
    expect(html).toContain("data-compare-at");
    expect(html).toMatch(/<s data-compare-at[^>]*><bdi>30,000/);
    expect(card(product("a", { compare_at_price: 25000 }))).not.toContain("data-compare-at");
  });

  it("reads from the right in Arabic and from the left in English", () => {
    expect(card(product("a"))).toContain("[direction:rtl]");
    const en = wrap(React.createElement(CatalogCard, { product: product("a"), locale: "en" }));
    expect(en).toContain("[direction:ltr]");
  });

  it("puts the add button on the photo, so a long price keeps the card's width", () => {
    const html = card(product("a", { price: 1250000 }));
    const photo = html.indexOf("aspect-square");
    const add = html.indexOf("data-catalog-add");
    const price = html.indexOf("data-catalog-price");
    expect(photo).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(photo);
    expect(price).toBeGreaterThan(add);
  });

  it("shows the merchant's key spec under the name, and nothing when it is missing", () => {
    expect(card(product("a", {}, { connector: "usb_c" }), { keySpecKey: "connector" })).toContain("تايب سي");
    expect(card(product("a"), { keySpecKey: "connector" })).not.toContain("data-key-spec");
  });
});

describe("product_grid catalog", () => {
  const props = {
    ...product_grid.defaultProps,
    mode: "auto" as const,
    query: { sort: "newest" as const, limit: 24 },
    card_style: "catalog" as const,
    catalog_controls: true,
    catalog_page_search: true,
    catalog_stock_chip: true,
    catalog_sticky_rail: true,
  };
  const products = [product("a"), product("b", { stock_quantity: 0 })];

  it("draws catalog cards with the in-stock chip right after «الكل»", () => {
    const html = renderSection(product_grid, props, { products });
    expect(html).toContain("data-catalog-card");
    expect(html).toContain("data-catalog-rail");
    const all = html.indexOf("الكل");
    const stock = html.indexOf("متوفر هسه");
    expect(all).toBeGreaterThan(-1);
    expect(stock).toBeGreaterThan(all);
  });

  it("does not draw its own search box when the page's bar drives it", () => {
    expect(renderSection(product_grid, props, { products })).not.toContain("data-catalog-search=");
  });

  it("leaves out the in-stock chip when nothing is in stock", () => {
    const html = renderSection(product_grid, props, { products: [product("b", { stock_quantity: 0 })] });
    expect(html).not.toContain("متوفر هسه");
  });

  it("asks for product attributes only when the card shows a key spec", () => {
    const section = (base: Record<string, unknown>) => ({ id: "s", type: "product_grid", enabled: true, base });
    expect(pageNeedsProductAttributes([section({ ...props })])).toBe(false);
    expect(pageNeedsProductAttributes([section({ ...props, key_spec_attribute: "connector" })])).toBe(true);
    expect(pageNeedsProductAttributes([section({ ...props, card_style: "price_pill", key_spec_attribute: "x" })])).toBe(false);
  });
});

describe("search_bar_live", () => {
  const categories = [
    { id: "c1", name: "شواحن", slug: "chargers" },
    { id: "c2", name: "سماعات", slug: "audio" },
  ] as Category[];

  it("names the store's own first category in the hint, with the cart beside it", () => {
    const html = renderSection(search_bar_live, search_bar_live.defaultProps, { categories });
    expect(html).toContain('role="search"');
    expect(html).toContain("دوّر على شواحن");
    expect(html).toContain("data-search-live-cart");
  });

  it("falls back to a plain hint for a store with no categories", () => {
    expect(renderSection(search_bar_live, search_bar_live.defaultProps)).toContain("دوّر على منتج");
  });

  it("starts on the right in Arabic: the field's own direction, the cart on the left", () => {
    const ar = renderSection(search_bar_live, search_bar_live.defaultProps, { categories });
    expect(ar).toContain('dir="rtl"');
    expect(ar).toContain("flex-row-reverse");
    const en = renderSection(search_bar_live, search_bar_live.defaultProps, {
      categories,
      runtime: { ...runtime, locale: "en" },
    });
    expect(en).toContain('dir="ltr"');
    expect(en).not.toContain("flex-row-reverse");
  });

  it("can hide the cart button, and sticks only when asked", () => {
    const html = renderSection(search_bar_live, { show_cart: false, sticky: false });
    expect(html).not.toContain("data-search-live-cart");
    expect(search_bar_live.stickyWrapper?.({ show_cart: true, sticky: true })).toBe(true);
    expect(search_bar_live.stickyWrapper?.({ show_cart: true, sticky: false })).toBe(false);
  });
});

describe("cart_bar", () => {
  it("renders nothing while the cart is empty", () => {
    expect(renderSection(cart_bar, cart_bar.defaultProps)).toBe("");
  });
});

describe("product_finder invite", () => {
  const props = {
    ...product_finder.defaultProps,
    presentation: "invite" as const,
    heading_i18n: { ar: "محتار أي واحد تاخذ؟" },
    result_limit: 1,
    questions: [
      {
        prompt_i18n: { ar: "شنو منفذ تلفونك؟" },
        attribute_key: "connector",
        answers: [
          { label_i18n: { ar: "تايب سي" }, value: "usb_c" },
          { label_i18n: { ar: "آيفون" }, value: "lightning" },
        ],
      },
    ],
  };
  const products = [product("a", {}, { connector: "usb_c" })];

  it("shows a small card that opens the quiz, not the quiz itself", () => {
    const html = renderSection(product_finder, props, { products });
    expect(html).toContain("data-finder-invite");
    expect(html).toContain("محتار أي واحد تاخذ؟");
    expect(html).not.toContain("شنو منفذ تلفونك؟");
  });

  it("the card reads from the right in Arabic, its arrow pointing on", () => {
    const ar = renderSection(product_finder, props, { products });
    expect(ar).toContain("flex-row-reverse");
    expect(ar).toContain(">chevron_left<");
    const en = renderSection(product_finder, props, { products, runtime: { ...runtime, locale: "en" } });
    expect(en).toContain(">chevron_right<");
  });

  it("is hidden until the merchant writes questions", () => {
    expect(renderSection(product_finder, { ...props, questions: [] }, { products })).toBe("");
  });

  it("the reason lists only the answers the pick truly meets, in the shopper's words", () => {
    const attrs = products[0].attributes ?? [];
    expect(
      finderReasons(attrs, [{ attribute_key: "connector", value: "usb_c" }], props.questions, "ar"),
    ).toEqual(["تايب سي"]);
    expect(
      finderReasons(attrs, [{ attribute_key: "connector", value: "lightning" }], props.questions, "ar"),
    ).toEqual([]);
  });
});

describe("product_attributes tiles and folded table", () => {
  const p = product("a", {}, { connector: "usb_c", battery: 40, wireless: true });

  it("tiles name each spec before its value for a screen reader, and read from the right in Arabic", () => {
    const html = renderSection(product_attributes, { ...product_attributes.defaultProps, layout: "tiles" as const }, { product: p });
    expect(html.indexOf("<dt")).toBeLessThan(html.indexOf("<dd"));
    expect(html).toContain("[direction:rtl]");
  });

  it("the folded table shows an arrow that turns when it opens", () => {
    const html = renderSection(
      product_attributes,
      { ...product_attributes.defaultProps, layout: "table_folded" as const, start_collapsed: true },
      { product: p },
    );
    expect(html).toContain("expand_more");
    expect(html).toContain("group-open:rotate-180");
  });

  it("tiles show big values with their unit and label, and skip yes/no", () => {
    const html = renderSection(product_attributes, { ...product_attributes.defaultProps, layout: "tiles" as const }, { product: p });
    expect(html).toContain("data-spec-tiles");
    expect(html).toContain("40");
    expect(html).toContain("ساعة");
    expect(html).toContain("البطارية");
    expect(html).not.toContain("لاسلكي");
  });

  it("the folded table opens on tap and starts closed when asked", () => {
    const html = renderSection(
      product_attributes,
      { ...product_attributes.defaultProps, layout: "table_folded" as const, start_collapsed: true },
      { product: p },
    );
    expect(html).toContain("data-specs-folded");
    expect(html).not.toContain(" open=");
  });

  it("tiles render nothing for a product with no attributes", () => {
    expect(
      renderSection(product_attributes, { ...product_attributes.defaultProps, layout: "tiles" as const }, { product: product("b") }),
    ).toBe("");
  });
});

describe("category_grid tiles", () => {
  const categories = [
    { id: "c1", name: "سماعات", slug: "audio", image_url: "https://cdn.example.com/a.webp" },
    { id: "c2", name: "شحن", slug: "power" },
  ] as Category[];

  it("draws one row of small tiles linking to each category, with an icon when there is no photo", () => {
    const html = renderSection(category_grid, { ...category_grid.defaultProps, heading_i18n: undefined, layout: "tiles" as const }, { categories });
    expect(html).toContain("data-category-tiles");
    expect(html).toContain('href="/categories/audio"');
    expect(html).toContain("سماعات");
    expect(html).toContain("category");
  });

  it("keeps the big cards when no layout is set", () => {
    const html = renderSection(category_grid, category_grid.defaultProps, { categories });
    expect(html).not.toContain("data-category-tiles");
  });
});

describe("product page, plain look", () => {
  const sale = product("p", { price: 1250000, compare_at_price: 1400000, stock_quantity: 2, images: ["/a.jpg", "/b.jpg"], image_url: "/a.jpg" });

  it("the header says the price, the old price and the saving once, in the shopper's language", () => {
    const props = { ...pdp_info_block.defaultProps, look: "plain" as const };
    const ar = renderSection(pdp_info_block, props, { product: sale });
    expect(ar).toContain("data-pdp-info-plain");
    expect(ar).toContain("[direction:rtl]");
    expect(ar).toContain("وفّر 150,000");
    expect(ar).toContain("باقي 2 بس");
    const en = renderSection(pdp_info_block, props, { product: sale, runtime: { ...runtime, locale: "en" } });
    expect(en).toContain("Save 150,000 IQD");
  });

  it("the header keeps its Candy Bento look when no look is set", () => {
    expect(renderSection(pdp_info_block, pdp_info_block.defaultProps, { product: sale })).not.toContain("data-pdp-info-plain");
  });

  it("the gallery drops the photo stickers and keeps the thumbnails in the photo's column, from the right in Arabic", () => {
    const props = { ...pdp_gallery.defaultProps, look: "plain" as const };
    const html = renderSection(pdp_gallery, props, { product: sale });
    expect(html).not.toContain("150,000");
    expect(html).toMatch(/mx-auto max-w-xl \[direction:rtl\]/);
  });
});

describe("about page: brand_story, plain look", () => {
  const STORY = brand_story.schema.parse({
    title_i18n: { ar: "منو احنا؟", en: "Who we are" },
    paragraphs_i18n: { ar: "متجر عراقي.\n\nالدفع عند الاستلام.", en: "An Iraqi store.\n\nCash on delivery." },
    link_label_i18n: { ar: "تصفح المنتجات", en: "Browse products" },
    link_href: "/products",
    look: "plain",
  });
  const about = { ...runtime, page_id: "about" as const };
  const ar = renderSection(brand_story, STORY, { runtime: about });
  const en = renderSection(brand_story, STORY, { runtime: { ...about, locale: "en" } });

  it("leads the About page with its h1, on the reader's side", () => {
    expect(ar).toMatch(/<h1 data-i18n-field="title_i18n"[^>]*>منو احنا؟<\/h1>/);
    expect(ar).toContain("items-end text-right");
    expect(en).toContain("items-start text-left");
    expect(renderSection(brand_story, STORY)).toMatch(/<h2 data-i18n-field="title_i18n"/);
  });

  it("draws one paragraph per blank-line block, and one button with the arrow on the reading side", () => {
    expect(ar.match(/<p class="font-bk-body text-base/g)).toHaveLength(2);
    expect(ar).toMatch(/<a [^>]*class="[^"]*flex-row-reverse[^"]*" href="\/products"/);
    expect(ar).toContain("chevron_left");
    expect(en).toContain("chevron_right");
    expect(en).not.toContain("flex-row-reverse");
  });

  it("has no sticker, no tilt and no stand-in panel, and no picture until there is one", () => {
    for (const html of [ar, en]) {
      expect(html).not.toMatch(/rotate|auto_awesome|bento|<img/);
    }
    const withPhoto = renderSection(brand_story, { ...STORY, accent_image_url: "https://example.com/shop.jpg" }, { runtime: about });
    expect(withPhoto).toContain("md:grid-cols-2");
    expect(withPhoto).toContain("md:order-first");
    expect(withPhoto).toContain("<img");
  });

  it("is absent from defaultProps, and a bad value falls back to the default look", () => {
    expect(brand_story.defaultProps).not.toHaveProperty("look");
    expect(brand_story.schema.parse({ ...STORY, look: "fancy" }).look).toBeUndefined();
  });
});

describe("brand_story defaults", () => {
  const about = { ...runtime, page_id: "about" as const };

  it("tell no sample brand's story: no name, place or founding year the merchant never wrote", () => {
    const d = brand_story.defaultProps;
    expect(d.eyebrow_i18n).toBeUndefined();
    const words = JSON.stringify([d.title_i18n, d.paragraphs_i18n]);
    expect(words).not.toMatch(/Schneiders|شنايدرز|Karrada|الكرّادة|20\d\d/);
  });

  it("never link the About page to itself", () => {
    const html = renderSection(brand_story, brand_story.defaultProps, { runtime: about });
    expect(html).not.toContain('href="/about"');
    const home = renderSection(brand_story, brand_story.defaultProps);
    expect(home).toContain('href="/about"');
  });
});

describe("faq page: compact list with a page title", () => {
  const FAQ = faq_contact_split.schema.parse({
    eyebrow_i18n: { ar: "أسئلة وأجوبة" },
    title_i18n: { ar: "الأسئلة الأكثر شيوعاً", en: "Frequently asked questions" },
    sub_i18n: { ar: "أجوبة أكثر الأسئلة اللي توصلنا", en: "Answers to the questions we hear most" },
    compact: true,
    column: true,
    items: [{ q_i18n: { ar: "شكد يطول التوصيل؟" }, a_i18n: { ar: "يومين." } }],
    contact: { title_i18n: { ar: "عندك أسئلة ثانية؟" }, sub_i18n: { ar: "راسلنا." }, cta_label_i18n: { ar: "تواصل ويانا" }, whatsapp_number: "" },
  });
  const faqPage = { ...runtime, page_id: "faq" as const };

  it("titles the page with its h1 at the chapter scale, the sub line under it", () => {
    const html = renderSection(faq_contact_split, FAQ, { runtime: faqPage });
    expect(html).toMatch(/<h1 data-i18n-field="title_i18n" class="[^"]*text-bk-chapter[^"]*">الأسئلة الأكثر شيوعاً<\/h1>/);
    expect(html).toContain("أجوبة أكثر الأسئلة اللي توصلنا");
    expect(html).toContain("items-end text-right");
  });

  it("keeps the sub line off a list that does not lead its page", () => {
    const html = renderSection(faq_contact_split, FAQ, { runtime: { ...runtime, page_id: "product" } });
    expect(html).not.toContain("<h1");
    expect(html).not.toContain("أجوبة أكثر الأسئلة اللي توصلنا");
  });
});

