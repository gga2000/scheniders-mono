// @vitest-environment jsdom
// A product the merchant picks by hand shows whatever the size of the shop.
// A page loads the first products of a big catalogue, and a section says which
// others it picked (`SectionDefinition.picks`), so they are read as well. This
// walks every section for the fields the store editor gives a product picker
// (by their name: `product_id`, `…product_ids`): a new one cannot be left out.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SectionInstance } from "@scheniders/shared";
import { fixtureTenant, productRuntime } from "./_pdp-fixtures";
import { filledExamples, unwrap, type SchemaNode } from "./_filled-props";
import type { SectionRenderContext } from "./_types";
import { getSection, listSections, pagePicks } from "./index";
import type { Product } from "./types";

beforeEach(() => {
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  const Observer = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
});
afterEach(cleanup);

/** Where the editor shows a product picker: "product_ids", "slides[].product_id". */
function pickersIn(node: SchemaNode, path = ""): string[] {
  const { def } = unwrap(node);
  if (def.type === "array" && def.element) return pickersIn(def.element, `${path}[]`);
  return Object.entries(def.shape ?? {}).flatMap(([key, child]) => {
    const at = path ? `${path}.${key}` : key;
    return key === "product_id" || key.endsWith("product_ids") ? [at] : pickersIn(child, at);
  });
}

/** Fields that say something about a product the page already has. */
const ABOUT_A_PRODUCT = new Set([
  // Which product a photo is of: it only orders the photos on that product's page.
  "image_gallery images[].product_ids",
  // Words for the product on the page.
  "pdp_direct_order scent_card.quote_picks[].product_id",
  "pdp_direct_order scent_card.product_copy[].product_id",
]);

const pickers = listSections().flatMap((section) =>
  pickersIn(section.schema as unknown as SchemaNode)
    .filter((path) => !ABOUT_A_PRODUCT.has(`${section.type} ${path}`))
    .map((path) => ({ type: section.type, path })),
);

const product = (name: string): Product => ({
  id: `id-${name}`,
  slug: name.toLowerCase(),
  name,
  price: 25_000,
  image_url: `https://x.example/${name}.jpg`,
  stock_quantity: 5,
  category_id: "c1",
  dimensions: { width_cm: 60, height_cm: 85, depth_cm: 60 },
  // The scenes that draw to size, or count by weight, read it off the product.
  feature_cards: [
    { title: "القدرة", body: "900 واط" },
    { title: "الوزن", body: "10 كغم" },
    { title: "قطر العلبة", body: "40 ملم" },
    { title: "القياس", body: "52-18-145" },
  ],
});
const FIRST_OF_THE_SHOP = ["Alpha", "Beta", "Gamma", "Delta"].map(product);
const PICKED = ["Quartz", "Zircon", "Opal", "Topaz"].map(product);

const shop = (over: Partial<SectionRenderContext> = {}): SectionRenderContext => ({
  tenant: fixtureTenant,
  runtime: { ...productRuntime, page_id: "home" },
  products: FIRST_OF_THE_SHOP,
  categories: [{ id: "c1", name: "أجهزة", slug: "devices" }],
  category_product_ids: { c1: [...FIRST_OF_THE_SHOP, ...PICKED].map((p) => p.id) },
  ...over,
});

/** The setting that makes the section read the picker. */
const READ_WHEN: Record<string, Record<string, unknown>> = {
  "product_grid manual_product_ids": { mode: "manual" },
  "product_grid pinned_product_ids": { mode: "mixed" },
  // The merchant's own photo takes the bar's place, plates and all.
  "load_bar product_ids": { image_url: undefined },
  // It takes the kitchen's too, with the fridge the picks hang on.
  "enamel_hero product_ids": { image_url: "" },
  // The slider opens on a week.
  "beard_length picks[].product_id": { picks: [{ product_id: "", length: "week" }] },
  // The rest open on the first of theirs.
  "wake_hour picks[].product_id": { picks: [{ product_id: "", hour: "dawn" }] },
  "water_depth picks[].product_id": { picks: [{ product_id: "", depth: "hand_wash" }] },
  "who_wants picks[].product_id": { picks: [{ product_id: "", who: "you" }] },
  // The shelf of the shop's own picks; the other kind is its most ordered.
  "scent_shelf product_ids": { kind: "close" },
  // A perfume stands in the show once the shop gave it a room.
  "scent_show product_ids": {
    rooms: Object.fromEntries(
      PICKED.map((p) => [p.slug, { photo: "https://x.example/room.jpg", wall: ["#3b2a66", "#4a3580", "#5a4296"], floor: ["#32245a", "#3f2e70", "#4b3884"], cap: 0.3, ends: 0.8 }]),
    ),
  },
};

/** A list that takes fewer than the four: on a fridge's door there is room for two. */
const TAKES: Record<string, number> = { "enamel_hero product_ids": 2 };
const pickedFor = (type: string, path: string) => PICKED.slice(0, TAKES[`${type} ${path}`]);

/** The section with the products picked at `path`. */
function withPicks(type: string, path: string): Record<string, unknown> {
  const picked = pickedFor(type, path);
  const section = getSection(type)!;
  const props = { ...filledExamples(section)[0].props, ...READ_WHEN[`${type} ${path}`] };
  const [list, field] = path.split("[].");
  const items = (props[list] as Record<string, unknown>[] | undefined) ?? [];
  if (!field) props[list] = picked.map((p) => p.id);
  // A list of products in each item, or one product an item.
  else if (field.endsWith("product_ids")) props[list] = items.map((item) => ({ ...item, [field]: picked.map((p) => p.id) }));
  else props[list] = picked.map((p) => ({ ...items[0], [field]: p.id }));
  return section.schema.parse(props) as Record<string, unknown>;
}

/** The page a section only shows on. */
const ON_PAGE: Record<string, Partial<SectionRenderContext>> = { desk_row: { product: FIRST_OF_THE_SHOP[0] } };

/** What the picked products must be for the section to draw them. */
const PICKED_AS: Record<string, Partial<Product>> = {
  "hand_swatch product_ids": {
    variant_summary: ["أحمر", "وردي"].map((colour) => ({ option_values: { اللون: colour }, available: 3, image_url: null })),
  },
};

/** The button that opens the part of the section the picker fills. */
const OPENED_BY: Record<string, string> = {
  "routine_switch evening_steps[].product_id": "المسا",
  "hair_part straight_product_ids": "ناعم",
  "hair_part wavy_product_ids": "مموج",
  "hair_part curly_product_ids": "كيرلي",
  "pot_lid dishes[].product_ids": "شيل الغطا",
  "stove_knob product_ids": "شكد ميزانيتك؟ دوّر الزر",
  "load_bar product_ids": "ضيف قرص",
  "ribbon_pull product_ids": "جرّ القرديلة",
};

const drawn = (type: string, props: unknown, ctx: SectionRenderContext): string =>
  render(createElement(getSection(type)!.render as React.ComponentType<{ props: unknown; ctx: SectionRenderContext }>, { props, ctx })).container.innerHTML;

/** Which of these the markup shows (never the markup itself: a failed test
 *  would print the whole section). */
const shows = (html: string, ...texts: string[]) => texts.filter((text) => html.includes(text));

describe("a product picked by hand", () => {
  it("is found in every section that has a product picker", () => {
    expect(pickers.length).toBeGreaterThan(12);
    expect(pickers.filter(({ type }) => !getSection(type)?.picks)).toEqual([]);
  });

  it.each(pickers)("$type $path: shows, though the page did not load it", ({ type, path }) => {
    const props = withPicks(type, path);
    expect(getSection(type)?.picks?.(props)).toEqual(expect.arrayContaining(pickedFor(type, path).map((p) => p.id)));
    let html = drawn(type, props, shop({ ...ON_PAGE[type], picked_products: PICKED.map((p) => ({ ...p, ...PICKED_AS[`${type} ${path}`] })) }));
    const button = OPENED_BY[`${type} ${path}`];
    if (button) {
      fireEvent.click(screen.getByRole("button", { name: button }));
      html = document.body.innerHTML;
    }
    expect(shows(html, "Quartz")).toEqual(["Quartz"]);
  });

  it("is left out when the store no longer shows it, and the section fills itself", () => {
    const html = drawn("device_stage", withPicks("device_stage", "product_ids"), shop());
    expect(shows(html, "Quartz", "Alpha")).toEqual(["Alpha"]);
  });

  it("never joins a list that fills itself", () => {
    const newest = getSection("product_grid")!.schema.parse({ ...(getSection("product_grid")!.defaultProps as object), mode: "auto" });
    const html = drawn("product_grid", newest, shop({ picked_products: PICKED }));
    expect(shows(html, "Quartz", "Alpha")).toEqual(["Alpha"]);
  });
});

describe("pagePicks", () => {
  const section = (type: string, base: Record<string, unknown>, more: Partial<SectionInstance> = {}): SectionInstance => ({
    id: type,
    type,
    enabled: true,
    base,
    ...more,
  });

  it("names each pick of the page once, and none of a section that is off", () => {
    expect(
      pagePicks([
        section("device_stage", { product_ids: ["a", "b"] }),
        section("counter_shelf", { product_ids: ["b", "c"] }),
        section("pegboard_hero", { product_ids: ["d"] }, { enabled: false }),
        section("no_such_section", { product_ids: ["e"] }),
      ]),
    ).toEqual(["a", "b", "c"]);
  });

  it("reads what a variant of the section picks instead", () => {
    const variants = [{ id: "v", label: "English", conditions: [], priority: 1, override: { product_ids: ["z"] } }];
    expect(pagePicks([section("device_stage", { product_ids: ["a"] }, { variants })])).toEqual(["a", "z"]);
  });

  it("a grid that fills itself picks nothing, whatever it once held", () => {
    const ids = { manual_product_ids: ["a"], pinned_product_ids: ["b"] };
    expect(pagePicks([section("product_grid", { mode: "auto", ...ids })])).toEqual([]);
    expect(pagePicks([section("product_grid", { mode: "manual", ...ids })])).toEqual(["a"]);
    expect(pagePicks([section("product_grid", { mode: "mixed", ...ids })])).toEqual(["b"]);
  });

  it("takes anything malformed as no pick", () => {
    expect(pagePicks(undefined)).toEqual([]);
    expect(pagePicks({} as unknown as SectionInstance[])).toEqual([]);
    expect(
      pagePicks([
        section("device_stage", { product_ids: "a" }),
        section("counter_shelf", { product_ids: [null, 7, ""] }),
        section("shop_the_look", { hotspots: [null, { product_id: 3 }] }),
        section("spec_compare", null as unknown as Record<string, unknown>),
      ]),
    ).toEqual([]);
  });
});

describe("a tile that opens a product", () => {
  const doors = ["bento_links", "route_list", "enamel_hero", "pet_doors"];
  const tiles = (type: string, first: object) => {
    const { schema, defaultProps } = getSection(type)!;
    return schema.parse({
      ...(defaultProps as object),
      items: [first, { href: "/categories/devices" }, { href: "/categories/devices", label_i18n: { ar: "كل الأجهزة" } }],
    });
  };

  it.each(doors)("%s: is named by the product, and picks it by its slug", (type) => {
    const props = tiles(type, { href: "/products/quartz" });
    expect(getSection(type)?.picks?.(props)).toEqual(["quartz"]);
    expect(shows(drawn(type, props, shop({ picked_products: PICKED })), ">Quartz<")).toEqual([">Quartz<"]);
    cleanup();
    // Its own words win.
    const named = tiles(type, { href: "/products/quartz", label_i18n: { ar: "الجديد" } });
    expect(shows(drawn(type, named, shop({ picked_products: PICKED })), ">Quartz<", ">الجديد<")).toEqual([">الجديد<"]);
  });

  it.each(doors)("%s: stays shut when the store no longer shows the product", (type) => {
    const html = drawn(type, tiles(type, { href: "/products/gone", label_i18n: { ar: "الجديد" } }), shop());
    expect(shows(html, "الجديد", "/products/gone")).toEqual([]);
  });

  it("a link typed with a broken % does not take the page down", () => {
    const props = tiles("bento_links", { href: "/products/%E0%A4%A", label_i18n: { ar: "الجديد" } });
    expect(getSection("bento_links")?.picks?.(props)).toEqual(["%E0%A4%A"]);
    expect(shows(drawn("bento_links", props, shop()), "الجديد", "كل الأجهزة")).toEqual(["كل الأجهزة"]);
  });
});
