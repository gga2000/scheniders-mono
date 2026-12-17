// The Beauty pieces: product tints (and their contrast), need tiles and
// the filter behind them, the colour-field hero, the routine bundle, the
// ingredient rings, the morning/night how-to, tinted cards and the tinted
// gallery stage. (Static markup only; this package has no DOM library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseProductAttributeDefs, resolveProductAttributes } from "@scheniders/shared";
import type { Bundle } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { CatalogCard } from "./helpers/catalog-card";
import { PRODUCT_TINTS, productTintName } from "./helpers/product-tint";
import { matchesNeed } from "./helpers/catalog-filter";
import need_tiles, { resolveNeedTiles } from "./need_tiles";
import hero_color_field, { resolveColorSlides } from "./hero_color_field";
import product_bundles from "./product_bundles";
import { routineTotals } from "./product_bundles.routine";
import product_attributes from "./product_attributes";
import usage_steps, { stepsFrom } from "./usage_steps";
import pdp_gallery from "./pdp_gallery";
import image_gallery from "./image_gallery";
import product_grid from "./product_grid";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Category, Product } from "./types";

const DEFS = parseProductAttributeDefs([
  {
    id: "d1", key: "concern", kind: "enum", display_order: 0,
    name_i18n: { ar: "الهدف" },
    options: [
      { value: "hydration", label_i18n: { ar: "ترطيب" } },
      { value: "brightening", label_i18n: { ar: "تفتيح" } },
    ],
  },
  {
    id: "d2", key: "tint", kind: "enum", display_order: 1,
    name_i18n: { ar: "لون الخلفية" },
    options: Object.keys(PRODUCT_TINTS).map((value) => ({ value, label_i18n: { ar: value } })),
  },
  {
    id: "d3", key: "vitamin_c", kind: "range", display_order: 2,
    name_i18n: { ar: "فيتامين C" }, range_min: 0, range_max: 100, unit_i18n: { ar: "%" },
  },
  { id: "d4", key: "how_to_am", kind: "text", display_order: 3, name_i18n: { ar: "الصبح" } },
  { id: "d5", key: "how_to_pm", kind: "text", display_order: 4, name_i18n: { ar: "بالليل" } },
  {
    id: "d6", key: "volume", kind: "range", display_order: 5,
    name_i18n: { ar: "الحجم" }, range_min: 0, range_max: 500, unit_i18n: { ar: "مل" },
  },
]);

function product(id: string, over: Partial<Product> = {}, values: Record<string, unknown> = {}): Product {
  return {
    id,
    name: `سيروم ${id}`,
    price: 20000,
    stock_quantity: 10,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://cdn.example.com/${id}.webp`,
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
  return renderToStaticMarkup(<StoreBaseProvider base="">{node}</StoreBaseProvider>);
}

function renderSection<P>(
  def: SectionDefinition<P>,
  props: NoInfer<P>,
  ctx: Partial<SectionRenderContext> = {},
): string {
  return wrap(React.createElement(def.render, { props, ctx: ctxWith(ctx) }));
}

/** WCAG relative luminance and contrast, for the tint check. */
function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
}

describe("product tints", () => {
  it("keep the Beauty ink at 4.5:1 or better on every tint", () => {
    for (const [name, tint] of Object.entries(PRODUCT_TINTS)) {
      expect(contrast("#2b1f23", tint), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("use the merchant's chosen tint, else the same one every time from the id", () => {
    expect(productTintName(product("a", {}, { tint: "sage" }))).toBe("sage");
    const first = productTintName(product("xyz"));
    expect(productTintName(product("xyz"))).toBe(first);
    expect(Object.keys(PRODUCT_TINTS)).toContain(first);
  });

  it("put a catalog card's photo on the product's tint only when asked", () => {
    const p = product("a", {}, { tint: "butter" });
    const tinted = wrap(React.createElement(CatalogCard, { product: p, locale: "ar", tinted: true }));
    expect(tinted).toContain(PRODUCT_TINTS.butter);
    const plain = wrap(React.createElement(CatalogCard, { product: p, locale: "ar" }));
    expect(plain).not.toContain(PRODUCT_TINTS.butter);
  });

  it("set the gallery stage on the product's tint when asked", () => {
    const p = product("a", {}, { tint: "sky" });
    const props = { ...pdp_gallery.defaultProps, stage_tint: true };
    expect(renderSection(pdp_gallery, props, { product: p })).toContain(PRODUCT_TINTS.sky);
    expect(renderSection(pdp_gallery, pdp_gallery.defaultProps, { product: p })).not.toContain(PRODUCT_TINTS.sky);
  });
});

describe("need tiles", () => {
  const items = [
    { label_i18n: { ar: "ترطيب" }, attribute_key: "concern", attribute_value: "hydration", tint: "sky" as const },
    { label_i18n: { ar: "إشراق" }, attribute_key: "concern", attribute_value: "brightening" },
  ];
  const props = { ...need_tiles.defaultProps, items };
  const products = [product("a", {}, { concern: "hydration" }), product("b")];

  it("draws only the needs some product answers", () => {
    const tiles = resolveNeedTiles(props, ctxWith({ products }));
    expect(tiles.map((t) => t.need.label)).toEqual(["ترطيب"]);
    expect(tiles[0].tint).toBe(PRODUCT_TINTS.sky);
    const html = renderSection(need_tiles, props, { products });
    expect(html).toContain("data-need-tiles");
    expect(html).toContain("ترطيب");
    expect(html).not.toContain("إشراق");
  });

  it("falls back to the store's categories when no need has a product", () => {
    const categories = [{ id: "c1", name: "عناية", slug: "skincare" }] as Category[];
    const tiles = resolveNeedTiles(props, ctxWith({
      products: [product("b")],
      categories,
      category_product_ids: { c1: ["b"] },
    }));
    expect(tiles.map((t) => t.need.label)).toEqual(["عناية"]);
  });

  it("renders nothing when nothing can be filtered", () => {
    expect(renderSection(need_tiles, props, { products: [product("b")] })).toBe("");
  });

  it("matches a need by the product's own value or real category membership", () => {
    const need = { id: "n", label: "ترطيب", attribute_key: "concern", attribute_value: "hydration" };
    expect(matchesNeed(products[0], need)).toBe(true);
    expect(matchesNeed(products[1], need)).toBe(false);
    expect(matchesNeed(products[1], { id: "c", label: "x", category_id: "c1" }, { c1: ["b"] })).toBe(true);
    // A half-set tile filters nothing in.
    expect(matchesNeed(products[0], { id: "h", label: "x", attribute_key: "concern" })).toBe(false);
  });
});

describe("hero_color_field", () => {
  it("falls back to the first in-stock products with a photo, each on its tint", () => {
    const products = [
      product("a", {}, { tint: "peach" }),
      product("b", { stock_quantity: 0 }),
      product("c", { image_url: null }),
      product("d"),
    ];
    const slides = resolveColorSlides(hero_color_field.defaultProps, ctxWith({ products }));
    expect(slides.map((s) => s.id)).toEqual(["a", "d"]);
    expect(slides[0].tint).toBe(PRODUCT_TINTS.peach);
    expect(slides[0].word).toBe("سيروم");
  });

  it("uses the merchant's slides once two have photos", () => {
    const products = [product("a"), product("b"), product("c")];
    const props = {
      ...hero_color_field.defaultProps,
      slides: [{ product_id: "c", benefit_i18n: { ar: "يرطّب" } }, { product_id: "a" }],
    };
    const slides = resolveColorSlides(props, ctxWith({ products }));
    expect(slides.map((s) => s.id)).toEqual(["c", "a"]);
    expect(slides[0].line).toBe("يرطّب");
  });

  it("renders nothing for a store with no photos", () => {
    expect(renderSection(hero_color_field, hero_color_field.defaultProps, { products: [product("a", { image_url: null })] })).toBe("");
  });
});

describe("routine bundle", () => {
  const steps = [product("a", { price: 10000 }), product("b", { price: 20000 }), product("c", { price: 30000 })];
  const bundle: Bundle = { id: "r1", product_ids: ["a", "b", "c"], kind: "percent", value: 10, enabled: true };

  it("saves only when every step is on, from the merchant's real discount", () => {
    const all = routineTotals(bundle, steps, new Set(["a", "b", "c"]));
    expect(all).toEqual({ regular: 60000, saving: 6000, total: 54000, complete: true });
    for (const on of [["a"], ["a", "b"], ["b", "c"], []]) {
      const t = routineTotals(bundle, steps, new Set(on));
      expect(t.saving, on.join()).toBe(0);
      expect(t.complete).toBe(false);
      expect(t.total).toBe(steps.filter((p) => on.includes(p.id)).reduce((s, p) => s + p.price, 0));
    }
  });

  it("renders nothing on the home page until the merchant sets up a bundle", () => {
    const props = { ...product_bundles.defaultProps, layout: "routine" as const };
    expect(renderSection(product_bundles, props, { products: steps })).toBe("");
  });

  it("draws the merchant's bundle as numbered steps with its full-routine saving", () => {
    const props = { ...product_bundles.defaultProps, layout: "routine" as const };
    const tenant = { id: "t1", business_name: "متجر", store_config_v2: { commerce: { bundles: [bundle] } } } as never;
    const html = renderSection(product_bundles, props, { products: steps, tenant });
    expect(html).toContain('data-routine-bundle="r1"');
    for (const p of steps) expect(html).toContain(`data-routine-step="${p.id}"`);
    expect(html).toContain("data-routine-saving");
  });
});

describe("product_attributes rings and tiles", () => {
  const p = product(
    "a",
    {},
    { concern: "hydration", vitamin_c: 10, volume: 30, tint: "sage", how_to_am: { ar: "١. غسول\n٢. سيروم" } },
  );

  it("draws a ring only for attributes measured in percent", () => {
    const html = renderSection(product_attributes, { ...product_attributes.defaultProps, layout: "rings" as const }, { product: p });
    expect(html).toContain("data-attribute-rings");
    expect(html).toContain('data-attribute-ring="vitamin_c"');
    expect(html).not.toContain('data-attribute-ring="volume"');
  });

  it("shows no rings for a product with no percentages", () => {
    expect(
      renderSection(product_attributes, { ...product_attributes.defaultProps, layout: "rings" as const }, { product: product("b", {}, { volume: 30 }) }),
    ).toBe("");
  });

  it("never shows the tint or a multi-line how-to as a spec", () => {
    const html = renderSection(product_attributes, { ...product_attributes.defaultProps, layout: "tiles" as const }, { product: p });
    expect(html).toContain("ترطيب");
    expect(html).not.toContain("لون الخلفية");
    expect(html).not.toContain("غسول");
  });
});

describe("usage_steps", () => {
  it("reads one step per line, without the merchant's numbers", () => {
    const p = product("a", {}, { how_to_am: { ar: "١. غسول\n\n2) سيروم\n- واقي" } });
    expect(stepsFrom(p, "how_to_am", "ar")).toEqual(["غسول", "سيروم", "واقي"]);
  });

  it("offers the morning/night toggle only when both are written", () => {
    const both = product("a", {}, { how_to_am: { ar: "غسول" }, how_to_pm: { ar: "كريم" } });
    expect(renderSection(usage_steps, usage_steps.defaultProps, { product: both })).toContain("data-usage-when");
    const one = product("b", {}, { how_to_am: { ar: "غسول" } });
    const html = renderSection(usage_steps, usage_steps.defaultProps, { product: one });
    expect(html).toContain("data-usage-steps");
    expect(html).not.toContain("data-usage-when");
  });

  it("renders nothing until the merchant writes a how-to", () => {
    expect(renderSection(usage_steps, usage_steps.defaultProps, { product: product("c") })).toBe("");
  });
});

describe("one editorial photo", () => {
  const one = [{ url: "https://cdn.example.com/texture.jpg" }];

  it("takes the full width only when the template asks", () => {
    const props = { ...image_gallery.defaultProps, layout: "carousel" as const, images: one };
    expect(renderSection(image_gallery, { ...props, single_wide: true })).toContain("aspect-[4/5]");
    // Every other store keeps its swipe row, byte for byte.
    expect(renderSection(image_gallery, props)).not.toContain("aspect-[4/5]");
  });
});

// ---------------------------------------------------------------------
// Audit (Nov 29): the document is LTR in every locale, so each Beauty
// piece takes a right-to-left direction of its own in Arabic, and the
// product page keeps to one buy column on a wide screen.
// ---------------------------------------------------------------------
const en = { ...runtime, locale: "en" as const };
const onProduct = { ...runtime, page_id: "product" as const };

describe("reading side and widths", () => {
  it("need tiles start on the right in Arabic, at the catalogue's width", () => {
    const props = {
      ...need_tiles.defaultProps,
      items: [{ label_i18n: { ar: "ترطيب", en: "Hydration" }, attribute_key: "concern", attribute_value: "hydration" }],
    };
    const products = [product("a", {}, { concern: "hydration" })];
    const ar = renderSection(need_tiles, props, { products });
    expect(ar).toContain("[direction:rtl]");
    expect(ar).toContain("max-w-6xl");
    expect(ar).not.toContain("flex-row-reverse");
    expect(renderSection(need_tiles, props, { products, runtime: en })).not.toContain("[direction:rtl]");
  });

  it("need tiles draw no other shelves on a category page", () => {
    const categories = [
      { id: "c1", name: "عناية", slug: "skincare" },
      { id: "c2", name: "مكياج", slug: "makeup" },
    ] as Category[];
    const ctx = { products: [product("b")], categories, category_product_ids: { c1: ["b"], c2: ["b"] } };
    expect(resolveNeedTiles(need_tiles.defaultProps, ctxWith(ctx)).length).toBe(2);
    expect(resolveNeedTiles(need_tiles.defaultProps, ctxWith({ ...ctx, category: categories[0] }))).toEqual([]);
  });

  it("the colour-field hero swipes and counts from the right in Arabic", () => {
    const products = [product("a"), product("b")];
    const ar = renderSection(hero_color_field, hero_color_field.defaultProps, { products });
    // The track and the dots.
    expect(ar.split("[direction:rtl]").length - 1).toBe(2);
    expect(ar).not.toContain("flex-row-reverse");
    expect(renderSection(hero_color_field, hero_color_field.defaultProps, { products, runtime: en })).not.toContain(
      "[direction:rtl]",
    );
  });

  it("the routine reads right to left, and keeps to the buy column on a product page", () => {
    const steps = [product("a"), product("b")];
    const tenant = {
      id: "t1",
      business_name: "متجر",
      store_config_v2: { commerce: { bundles: [{ id: "r1", product_ids: ["a", "b"], kind: "percent", value: 10 }] } },
    } as never;
    const props = { ...product_bundles.defaultProps, layout: "routine" as const };
    const home = renderSection(product_bundles, props, { products: steps, tenant });
    expect(home).toContain("[direction:rtl]");
    expect(home).toContain("max-w-3xl");
    const pdp = renderSection(product_bundles, props, { products: steps, tenant, product: steps[0], runtime: onProduct });
    expect(pdp).toContain("max-w-xl");
    expect(pdp).not.toContain("max-w-3xl");
  });

  it("rings and tiles sit in the buy column under a quiet heading, the first on the right", () => {
    const p = product("a", {}, { concern: "hydration", vitamin_c: 10 });
    for (const layout of ["rings", "tiles"] as const) {
      const html = renderSection(
        product_attributes,
        { ...product_attributes.defaultProps, layout, heading_i18n: { ar: "شنو بداخله" } },
        { product: p },
      );
      expect(html, layout).toContain("max-w-xl");
      expect(html, layout).toContain("[direction:rtl]");
      expect(html, layout).toMatch(/<h2 class="[^"]*text-right[^"]*">شنو بداخله<\/h2>/);
      expect(html, layout).not.toContain("scribble");
    }
    // A ring's name comes before its value, as a definition list needs.
    const ring = renderSection(product_attributes, { ...product_attributes.defaultProps, layout: "rings" as const }, { product: p });
    expect(ring.indexOf("<dt")).toBeLessThan(ring.indexOf("<dd"));
  });

  it("the how-to reads from the right in Arabic, in the buy column", () => {
    const p = product("a", {}, { how_to_am: { ar: "غسول" }, how_to_pm: { ar: "كريم" } });
    const html = renderSection(usage_steps, usage_steps.defaultProps, { product: p });
    expect(html).toContain("[direction:rtl]");
    expect(html).toContain("max-w-xl");
    expect(html).toContain('role="group" aria-label="شلون تستخدمينه"');
  });

  it("a short row of catalogue cards keeps card size instead of empty columns", () => {
    const props = {
      ...product_grid.defaultProps,
      card_style: "catalog" as const,
      mode: "auto" as const,
      query: { sort: "bestsellers" as const, limit: 2 },
      heading_i18n: { ar: "ممكن يعجبج" },
    };
    const two = renderSection(product_grid, props, { products: [product("a"), product("b")], runtime: onProduct });
    expect(two).toContain('data-catalog-width="true" class="mx-auto max-w-xl"');
    expect(two).not.toContain("xl:grid-cols-5");
    const many = renderSection(product_grid, { ...props, query: { sort: "bestsellers" as const, limit: 8 } }, {
      products: ["a", "b", "c", "d", "e", "f"].map((id) => product(id)),
    });
    expect(many).toContain("max-w-6xl");
    // Six on a home shelf: two even rows of three on a computer screen,
    // not five and a lone card; phones keep two across.
    expect(many).toContain("grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3");
    expect(many).not.toContain("xl:grid-cols-5");
    const seven = renderSection(product_grid, { ...props, query: { sort: "bestsellers" as const, limit: 8 } }, {
      products: ["a", "b", "c", "d", "e", "f", "g"].map((id) => product(id)),
    });
    expect(seven).toContain("xl:grid-cols-5");
  });
});
