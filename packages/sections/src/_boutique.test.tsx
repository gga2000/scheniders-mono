// The Boutique pieces: colours and sizes from real variants, the editorial
// card, the stories hero and its product fallback, the shoppable look and
// the colour/size picker. (Static markup only; this package has no DOM
// library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreBaseProvider } from "./helpers/store-context";
import { EditorialCard } from "./helpers/editorial-card";
import { colourHex, optionRows, productAxes, variantForPicks } from "./helpers/variant-axes";
import { lookPieces } from "./helpers/boutique-strings";
import hero_stories, { resolveStories } from "./hero_stories";
import shop_the_look, { resolveLook } from "./shop_the_look";
import pdp_variants from "./pdp_variants";
import product_grid from "./product_grid";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Product, ProductOptionSummary, ProductVariant } from "./types";

const COLOUR: ProductOptionSummary = {
  name: "اللون",
  option_type: "color",
  values: ["بيج", "أسود", "زيتوني"],
  values_metadata: [{ label: "زيتوني", hex: "#55602f" }],
};
const SIZE: ProductOptionSummary = { name: "المقاس", option_type: "size", values: ["S", "M", "L", "XL"] };

function variant(colour: string, size: string, stock: number, image: string | null = null): ProductVariant {
  return {
    id: `${colour}-${size}`,
    product_id: "coat",
    name: `${colour} / ${size}`,
    price: 85000,
    stock_quantity: stock,
    reserved_quantity: 0,
    image_url: image,
    option_values: { اللون: colour, المقاس: size },
  };
}

/** Beige in S–L, black in M–XL (XL nearly gone), olive in M only and sold out. */
const VARIANTS = [
  variant("بيج", "S", 4, "https://cdn.example.com/coat-beige.webp"),
  variant("بيج", "M", 6),
  variant("بيج", "L", 2),
  variant("أسود", "M", 5, "https://cdn.example.com/coat-black.webp"),
  variant("أسود", "L", 3),
  variant("أسود", "XL", 1),
  variant("زيتوني", "M", 0),
];

function product(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name: `قطعة ${id}`,
    price: 85000,
    stock_quantity: 10,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://cdn.example.com/${id}.webp`,
    ...over,
  };
}

const coat = product("coat", { variants: VARIANTS, options: [COLOUR, SIZE], sold_by_variant: true });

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

describe("colours and sizes from real variants", () => {
  it("lists colours and sizes in the merchant's order", () => {
    const axes = productAxes(coat);
    expect(axes.colour?.values.map((v) => v.label)).toEqual(["بيج", "أسود", "زيتوني"]);
    expect(axes.size?.values.map((v) => v.label)).toEqual(["S", "M", "L", "XL"]);
  });

  it("marks a colour with nothing left as unavailable, and keeps its photo", () => {
    const axes = productAxes(coat);
    const by = Object.fromEntries((axes.colour?.values ?? []).map((v) => [v.label, v]));
    expect(by["زيتوني"]?.available).toBe(false);
    expect(by["بيج"]?.image).toBe("https://cdn.example.com/coat-beige.webp");
  });

  it("opens only the sizes that exist in the chosen colour", () => {
    const beige = productAxes(coat, "بيج").size?.values ?? [];
    expect(beige.filter((v) => v.available).map((v) => v.label)).toEqual(["S", "M", "L"]);
    const black = productAxes(coat, "أسود").size?.values ?? [];
    expect(black.filter((v) => v.available).map((v) => v.label)).toEqual(["M", "L", "XL"]);
    expect(black.find((v) => v.label === "XL")?.left).toBe(1);
  });

  it("uses the merchant's swatch, else a colour word, else a stable colour", () => {
    expect(colourHex("زيتوني", COLOUR)).toBe("#55602f");
    expect(colourHex("أسود", COLOUR)).toBe("#1b1c1e");
    // The short words shops here use for olive and burgundy.
    expect(colourHex("زيتي", COLOUR)).toBe("#55602f");
    expect(colourHex("خمري", COLOUR)).toBe("#6f1a2c");
    expect(colourHex("نيلي سماوي", COLOUR)).toBe(colourHex("نيلي سماوي", COLOUR));
  });

  it("finds a variant only once every option is picked", () => {
    expect(variantForPicks(VARIANTS, { اللون: "بيج" })).toBeNull();
    expect(variantForPicks(VARIANTS, { اللون: "بيج", المقاس: "M" })?.id).toBe("بيج-M");
    // A combination the merchant never made has no variant.
    expect(variantForPicks(VARIANTS, { اللون: "بيج", المقاس: "XL" })).toBeNull();
  });

  it("closes values that cannot be bought with the other picks", () => {
    const rows = optionRows(coat, { المقاس: "XL" });
    const colours = rows.find((r) => r.kind === "colour")?.values ?? [];
    expect(colours.filter((v) => v.available).map((v) => v.label)).toEqual(["أسود"]);
  });

  it("reads the listing summary when the full variants are not loaded", () => {
    const listed = product("p", {
      options: [COLOUR, SIZE],
      variant_summary: [
        { option_values: { اللون: "بيج", المقاس: "M" }, available: 3, image_url: null },
        { option_values: { اللون: "بيج", المقاس: "L" }, available: 0, image_url: null },
      ],
    });
    const sizes = productAxes(listed).size?.values ?? [];
    expect(sizes.map((v) => [v.label, v.available])).toEqual([
      ["S", false],
      ["M", true],
      ["L", false],
      ["XL", false],
    ]);
  });

  it("gives a product without variants no axes at all", () => {
    expect(productAxes(product("plain"))).toEqual({ colour: null, size: null });
    expect(optionRows(product("plain"), {})).toEqual([]);
  });
});

describe("editorial card", () => {
  it("shows the sizes, striking through the ones that are gone, and the colours", () => {
    const html = wrap(<EditorialCard product={coat} locale="ar" />);
    expect(html).toContain("data-card-sizes");
    // Every size the coat comes in is on the card: all have some colour left.
    expect(html).toMatch(/data-card-size="in"[^>]*><bdi>S<\/bdi>/);
    expect(html).toMatch(/data-card-size="in"[^>]*><bdi>XL<\/bdi>/);
    const shoes = product("shoes", {
      options: [SIZE],
      variant_summary: [
        { option_values: { المقاس: "M" }, available: 2, image_url: null },
        { option_values: { المقاس: "L" }, available: 0, image_url: null },
      ],
    });
    expect(wrap(<EditorialCard product={shoes} locale="ar" />)).toMatch(/data-card-size="out"[^>]*><bdi>L<\/bdi>/);
    expect(html).toContain("data-card-colours");
    expect(html).toContain('href="/products/coat"');
  });

  it("draws no size strip or colour dots for a piece without variants", () => {
    const html = wrap(<EditorialCard product={product("plain")} locale="ar" />);
    expect(html).not.toContain("data-card-sizes");
    expect(html).not.toContain("data-card-colours");
  });

  it("says sold out only when nothing is left", () => {
    const gone = product("gone", { stock_quantity: 0 });
    expect(wrap(<EditorialCard product={gone} locale="ar" />)).toContain('data-stock-tag="sold_out"');
    expect(wrap(<EditorialCard product={product("ok")} locale="ar" />)).not.toContain("data-stock-tag");
  });
});

describe("stories hero", () => {
  const props = hero_stories.defaultProps;

  it("falls back to the first in-stock products with a photo, with their real prices", () => {
    const stories = resolveStories(props, ctxWith({
      products: [
        product("a"),
        product("b", { stock_quantity: 0 }),
        product("c", { image_url: null }),
        product("d"),
        product("e"),
        product("f"),
      ],
    }));
    expect(stories.map((s) => s.id)).toEqual(["a", "d", "e"]);
    expect(stories[0]?.href).toBe("/products/a");
    expect(stories[0]?.kicker).toContain("85");
    expect(stories[0]?.cta).toBe("شوف القطعة");
  });

  it("uses the merchant's own photos once added, and nothing else", () => {
    const own = { ...props, slides: [{ image_url: "https://cdn.example.com/story.jpg" }, { image_url: " " }] };
    const stories = resolveStories(own, ctxWith({ products: [product("a")] }));
    expect(stories.map((s) => s.image)).toEqual(["https://cdn.example.com/story.jpg"]);
  });

  it("renders nothing with no photo and no product", () => {
    expect(renderSection(hero_stories, props)).toBe("");
    expect(renderSection(hero_stories, props, { products: [product("a")] })).toContain("data-hero-stories");
  });
});

describe("shop the look", () => {
  const base = shop_the_look.defaultProps;

  it("renders nothing until there is a photo with real pieces on it", () => {
    expect(renderSection(shop_the_look, base, { products: [product("a")] })).toBe("");
    const noPieces = { ...base, image_url: "https://cdn.example.com/look.jpg" };
    expect(renderSection(shop_the_look, noPieces, { products: [product("a")] })).toBe("");
  });

  it("drops unknown or archived pieces and totals the real prices", () => {
    const props = {
      ...base,
      image_url: "https://cdn.example.com/look.jpg",
      hotspots: [
        { product_id: "a", x: 30, y: 40 },
        { product_id: "gone", x: 50, y: 50 },
        { product_id: "old", x: 60, y: 70 },
        { product_id: "b", x: 70, y: 80 },
      ],
    };
    const ctx = ctxWith({
      products: [product("a", { price: 85000 }), product("b", { price: 40000 }), product("old", { is_archived: true })],
    });
    const { spots, total } = resolveLook(props, ctx);
    expect(spots.map((s) => s.id)).toEqual(["a", "b"]);
    expect(total).toBe(125000);
    const html = renderSection(shop_the_look, props, { products: ctx.products });
    expect(html.match(/data-look-spot/g)).toHaveLength(2);
  });
});

describe("colour and size picker", () => {
  it("draws one row per option, nothing picked, the sold-out colour disabled", () => {
    const props = { ...pdp_variants.defaultProps, layout: "axes" as const };
    const html = renderSection(pdp_variants, props, { product: coat });
    expect(html).toContain("data-variant-axes");
    expect(html.match(/role="group"/g)).toHaveLength(2);
    expect(html).toMatch(/data-axis-value="زيتوني"[^>]*disabled/);
    expect(html).not.toContain('aria-pressed="true"');
  });

  it("falls back to the plain buttons for variants without option values", () => {
    const flat = product("flat", {
      variants: [{ id: "v1", product_id: "flat", name: "واحد", price: 1000, stock_quantity: 3 }],
    });
    const props = { ...pdp_variants.defaultProps, layout: "axes" as const };
    expect(renderSection(pdp_variants, props, { product: flat })).not.toContain("data-variant-axes");
  });
});

describe("reading side and widths", () => {
  const en = { ...runtime, locale: "en" as const };
  const look = {
    ...shop_the_look.defaultProps,
    image_url: "https://cdn.example.com/look.jpg",
    hotspots: [
      { product_id: "a", x: 30, y: 40 },
      { product_id: "b", x: 70, y: 80 },
    ],
  };
  const pieces = [product("a"), product("b")];

  it("the look keeps to one column on a wide screen and reads from the right in Arabic", () => {
    const ar = renderSection(shop_the_look, look, { products: pieces });
    expect(ar).toMatch(/data-look-column[^>]*max-w-xl[^>]*\[direction:rtl\]/);
    expect(ar).not.toContain("flex-row-reverse");
    const english = renderSection(shop_the_look, look, { products: pieces, runtime: en });
    expect(english).toContain("max-w-xl");
    expect(english).not.toContain("[direction:rtl]");
  });

  it("counts the look's pieces in Arabic's own number forms", () => {
    expect(renderSection(shop_the_look, look, { products: pieces })).toContain("قطعتين بالإطلالة");
    expect(lookPieces(3, "ar")).toBe("3 قطع بالإطلالة");
    expect(lookPieces(11, "ar")).toBe("11 قطعة بالإطلالة");
    expect(lookPieces(1, "en")).toBe("1 piece in the look");
    expect(lookPieces(4, "en")).toBe("4 pieces in the look");
  });

  it("the colour and size picker keeps to the buy column, first colour on the right in Arabic", () => {
    const props = { ...pdp_variants.defaultProps, layout: "axes" as const };
    const ar = renderSection(pdp_variants, props, { product: coat });
    expect(ar).toMatch(/max-w-xl[^"]*\[direction:rtl\]/);
    expect(renderSection(pdp_variants, props, { product: coat, runtime: en })).not.toContain("[direction:rtl]");
  });

  it("editorial cards fill from the right in Arabic, inside the content box, with the price leading", () => {
    const props = {
      ...product_grid.defaultProps,
      card_style: "editorial" as const,
      heading_i18n: { ar: "وصل جديد", en: "New in" },
      query: { sort: "newest" as const, limit: 8 },
      see_all_href: "/products",
    };
    const products = ["a", "b", "c", "d", "e", "f"].map((id) => product(id));
    const ar = renderSection(product_grid, props, { products });
    expect(ar).toContain('data-catalog-width="true" class="mx-auto max-w-6xl"');
    expect(ar).toMatch(/class="grid[^"]*lg:grid-cols-4 \[direction:rtl\]"/);
    expect(ar).not.toContain("xl:grid-cols-5");
    expect(ar).not.toContain("flex-row-reverse");
    // "See all" points onward the reading way.
    expect(ar).toContain("arrow_back");
    const english = renderSection(product_grid, props, { products, runtime: en });
    expect(english).not.toContain("[direction:rtl]");
    expect(english).toContain("arrow_forward");
  });

  it("a short row of editorial cards keeps card size", () => {
    const props = {
      ...product_grid.defaultProps,
      card_style: "editorial" as const,
      query: { sort: "bestsellers" as const, limit: 4 },
    };
    const ar = renderSection(product_grid, props, { products: ["a", "b", "c", "d"].map((id) => product(id)) });
    expect(ar).toContain("md:grid-cols-4");
    expect(ar).not.toContain("lg:grid-cols-4");
  });
});
