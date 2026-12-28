// @vitest-environment jsdom
// Every setting the store editor shows for a look changes something in it,
// and every setting it leaves out changes nothing (looks/unread-settings).

import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { AnySectionDefinition, SectionRenderContext } from "./_types";
import { fixtureTenant, productRuntime, saleProduct } from "./_pdp-fixtures";
import { toClientContext } from "./helpers/client-context";
import { getSection } from "./index";
import { PACKS } from "./looks";
import { lookIgnores, type LookSection } from "./looks/unread-settings";
import type { Product } from "./types";

const text = { ar: "كلام", en: "Words", ku: "وشە" };
const PHOTO = "https://x.example/p.jpg";

const products: Product[] = [
  { ...saleProduct, id: "p1", name: "أول", stock_quantity: 2, attributes: [{ def: { id: "d1", key: "ram", kind: "enum", label: { ar: "الرام" }, display_order: 0, is_filterable: true }, value: "8" }] as unknown as Product["attributes"] },
  { ...saleProduct, id: "p2", name: "ثاني", stock_quantity: 40, created_at: "2026-01-02T00:00:00Z" } as Product,
  { ...saleProduct, id: "p3", name: "ثالث", stock_quantity: 40, compare_at_price: null },
];

const ctx: SectionRenderContext = {
  tenant: { ...fixtureTenant, store_config: { contact: { phone: "07701234567", whatsapp_number: "07701234567" } } },
  runtime: { ...productRuntime, page_id: "home" },
  products,
  categories: [{ id: "c1", name: "موبايلات", slug: "phones", image_url: PHOTO, description: "وصف" }],
  category_product_ids: { c1: ["p1", "p2"] },
  category_covers: { c1: { count: 2, image: PHOTO } },
};

function sectionOf(type: LookSection): { def: AnySectionDefinition; settings: string[] } {
  const def = getSection(type);
  if (!def || !(def.schema instanceof z.ZodObject)) throw new Error(`${type}: no settings`);
  return { def, settings: Object.keys(def.schema.shape).filter((key) => key !== "look_id") };
}

// jsdom has neither. A foot with moving water asks whether it is on the screen,
// and whether to stand still.
beforeEach(() => {
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
});
afterEach(cleanup);

/** The top-level props a drawing asked for, the opened menus included. */
function settingsRead(draw: (props: Record<string, unknown>) => ReactElement, props: Record<string, unknown>): Set<string> {
  const read = new Set<string>();
  const watched = new Proxy(props, {
    get: (all, key) => {
      if (typeof key === "string") read.add(key);
      return Reflect.get(all, key) as unknown;
    },
    ownKeys: () => {
      throw new Error("A look that copies all its settings can't be checked: pass on the ones it uses.");
    },
  });
  const { container } = render(draw(watched));
  for (const button of [...container.querySelectorAll("button")]) fireEvent.click(button);
  return read;
}

describe("the header", () => {
  const { def, settings } = sectionOf("site_header");
  const props = def.schema.parse({
    ...(def.defaultProps as object),
    layout: "floating_pill",
    wordmark_i18n: text,
    wordmark_style: "plain",
    logo_image_url: PHOTO,
    surface: "overlay",
    overlay_cart: true,
    ask_label_i18n: text,
    badge_i18n: text,
  }) as Record<string, unknown>;

  it.each(PACKS.flatMap((pack) => Object.entries(pack.headers ?? {})))("%s", (id, Header) => {
    const read = settingsRead(
      (p) => <Header props={p as never} ctx={toClientContext(ctx)} categories={[{ id: "c1", label: "موبايلات", href: "/phones", image: PHOTO, count: 2 }]} />,
      props,
    );
    // The page itself holds the header in view (`stickyWrapper`), whoever draws it.
    read.add("sticky");
    expect(settings.filter((key) => !read.has(key)).sort()).toEqual(settings.filter((key) => lookIgnores("site_header", key, id)).sort());
  });
});

describe("the footer", () => {
  const { def, settings } = sectionOf("site_footer");
  const props = def.schema.parse({
    ...(def.defaultProps as object),
    layout: "boutique",
    wordmark_i18n: text,
    logo_image_url: PHOTO,
    links_heading_i18n: text,
    contact: { phone: "07701234567", address_i18n: text },
    legal: { company_name: "شركة", business_license: "1" },
    rights_i18n: text,
    social_links: { instagram: "https://instagram.com/x" },
    newsletter: { enabled: true },
  }) as Record<string, unknown>;

  it.each(PACKS.flatMap((pack) => Object.entries(pack.footers ?? {})))("%s", (id, Footer) => {
    const read = settingsRead((p) => <Footer props={p as never} ctx={toClientContext(ctx)} />, props);
    expect(settings.filter((key) => !read.has(key)).sort()).toEqual(settings.filter((key) => lookIgnores("site_footer", key, id)).sort());
  });
});

describe("the product grid", () => {
  const { def, settings } = sectionOf("product_grid");
  const Grid = def.render;
  const full = { catalog_controls: true };
  /** For each setting: what it is compared with, and what it is set to. */
  const TRY: Record<string, { from?: Record<string, unknown>; to: Record<string, unknown>[] }> = {
    mode: { from: { manual_product_ids: ["p3"] }, to: [{ mode: "manual" }] },
    query: { to: [{ query: { limit: 1 } }] },
    manual_product_ids: { from: { mode: "manual", manual_product_ids: ["p1"] }, to: [{ manual_product_ids: ["p3"] }] },
    pinned_product_ids: { from: { mode: "mixed" }, to: [{ pinned_product_ids: ["p3"] }] },
    heading_i18n: { to: [{ heading_i18n: text }] },
    enable_filters: { to: [{ enable_filters: true }] },
    scribble_color: { to: ["butter", "pink", "mint"].map((scribble_color) => ({ scribble_color })) },
    card_style: { to: ["price_pill", "catalog", "editorial", "showroom"].map((card_style) => ({ card_style })) },
    key_spec_attribute: { from: { card_style: "catalog" }, to: [{ key_spec_attribute: "ram" }] },
    card_tint: { from: { card_style: "catalog" }, to: [{ card_tint: true }] },
    card_action: { from: { card_style: "catalog" }, to: [{ card_action: "gift" }, { card_action: "book" }] },
    card_stagger: { from: { card_style: "editorial" }, to: [{ card_stagger: true }] },
    layout: { to: [{ layout: "row" }, { layout: "list" }] },
    eyebrow_i18n: { from: { heading_i18n: text }, to: [{ eyebrow_i18n: text }] },
    subheading_i18n: { to: [{ subheading_i18n: text }] },
    // Beside a shelf that leaves something out: one that shows the whole shop has nowhere to lead (LookGrid.moreNeedsMore).
    see_all_label_i18n: { from: { see_all_href: "/products", query: { limit: 1 } }, to: [{ see_all_label_i18n: text }] },
    see_all_href: { from: { query: { limit: 1 } }, to: [{ see_all_href: "/products" }] },
    show_stars: { from: { card_style: "price_pill" }, to: [{ show_stars: true }] },
    show_category_links: { to: [{ show_category_links: true }] },
    category_links_limit: { from: { show_category_links: true, category_links_limit: 1 }, to: [{ category_links_limit: 6 }] },
    catalog_controls: { to: [full] },
    catalog_search: { from: full, to: [{ catalog_search: true }] },
    catalog_page_search: { from: { ...full, catalog_search: true }, to: [{ catalog_page_search: true }] },
    catalog_stock_chip: { from: full, to: [{ catalog_stock_chip: true }] },
    catalog_sticky_rail: { from: full, to: [{ catalog_sticky_rail: true }] },
    catalog_toolbar: { from: full, to: [{ catalog_toolbar: false }] },
    catalog_page_size: { from: full, to: [{ catalog_page_size: 1 }] },
    show_discount_badge: { from: { card_style: "price_pill" }, to: [{ show_discount_badge: true }] },
    low_stock_threshold: { to: [{ low_stock_threshold: 5 }] },
  };

  it("has something to try for every setting", () => {
    expect(settings.filter((key) => !(key in TRY))).toEqual([]);
  });

  it.each(PACKS.flatMap((pack) => Object.keys(pack.grids ?? {})).map((id) => [id]))("%s", (id) => {
    const draw = (props: Record<string, unknown>) =>
      renderToStaticMarkup(
        <Grid props={def.schema.parse({ mode: "auto", query: {}, look_id: id, ...props })} ctx={{ ...ctx, categories: [...ctx.categories, { ...ctx.categories[0], id: "c2", slug: "cases", name: "كفرات" }], category_product_ids: { c1: ["p1", "p2"], c2: ["p3"] } }} />,
      );
    const changesNothing = settings.filter((key) => {
      const { from = {}, to } = TRY[key] ?? { to: [] };
      const before = draw(from);
      return to.every((change) => draw({ ...from, ...change }) === before);
    });
    expect(changesNothing.sort()).toEqual(settings.filter((key) => lookIgnores("product_grid", key, id)).sort());
  });
});
