// The Menu pieces: the hero and its photo fallback, the delivery chips and
// their labels, the box builder's boxes and pieces, and the menu's groups.
// (Static markup only; this package has no DOM library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Category, PageConfig } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { deliveryDayLabel, deliveryTimeLabel, choiceFor } from "./helpers/delivery-choice";
import { DeliveryChips } from "./helpers/delivery-chips.client";
import { piecesLabel } from "./helpers/menu-strings";
import { itemsLabel } from "./helpers/souq-strings";
import { boxBuilderPath, isBoxProduct } from "./helpers/box";
import { pickerOnPage } from "./helpers/variant-store";
import { CatalogCard } from "./helpers/catalog-card";
import { SchneidersProductCard } from "./helpers/product-card";
import { RenderPage } from "./RenderSection";
import hero_menu from "./hero_menu";
import delivery_when from "./delivery_when";
import box_builder, { resolveBoxes } from "./box_builder";
import menu_list, { resolveMenu } from "./menu_list";
import pdp_add_to_cart from "./pdp_add_to_cart";
import pdp_variants from "./pdp_variants";
import accordion_richtext from "./accordion_richtext";
import { narrowColumnClass } from "./helpers/buy-column";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";

function product(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name: `صنف ${id}`,
    price: 2000,
    stock_quantity: 10,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://cdn.example.com/${id}.webp`,
    ...over,
  };
}

function category(id: string, name: string, display_order: number): Category {
  return { id, name, name_ar: null, name_en: null, display_order, is_visible: true } as Category;
}

const PIECES = "pieces";
const TRAYS = "trays";
const box9 = product("box9", { name: "علبة 9 قطع", price: 15000, box_slots: 9, box_category_id: PIECES, category_id: null });
const box16 = product("box16", { name: "علبة 16 قطعة", price: 25000, box_slots: 16, box_category_id: PIECES, category_id: null });
const baklava = product("baklava", { name: "بقلاوة", category_id: PIECES });
const maamoul = product("maamoul", { name: "معمول", category_id: PIECES });
const gone = product("gone", { name: "كنافة", category_id: PIECES, stock_quantity: 0 });
const truffle = product("truffle", { name: "ترافل", category_id: "gifts" });
const tray = product("tray", { name: "صينية كنافة", price: 18000, category_id: TRAYS, short_description: "تكفي 6 أشخاص" });
const cake = product("cake", { name: "كيكة فستق", price: 35000, category_id: TRAYS, stock_quantity: 0 });
const loose = product("loose", { name: "عصير", category_id: null });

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
    tenant: { id: "t1", business_name: "حلا" } as never,
    runtime,
    products: [box16, box9, baklava, maamoul, gone, truffle, tray, cake, loose],
    categories: [category(TRAYS, "صواني وكيك", 2), category(PIECES, "قطع", 1), category("gifts", "هدايا", 3)],
    category_product_ids: { [PIECES]: ["baklava", "maamoul", "gone", "truffle"], [TRAYS]: ["tray", "cake"], gifts: ["truffle"] },
    ...over,
  } as SectionRenderContext;
}

function renderSection<P>(def: SectionDefinition<P>, props: NoInfer<P>, ctx: Partial<SectionRenderContext> = {}): string {
  return renderToStaticMarkup(
    <StoreBaseProvider base="">{React.createElement(def.render, { props, ctx: ctxWith(ctx) })}</StoreBaseProvider>,
  );
}

describe("hero_menu", () => {
  it("uses the merchant's photo, else their first product photo", () => {
    const own = renderSection(hero_menu, { ...hero_menu.defaultProps, image_url: "https://cdn.example.com/tray.jpg" });
    expect(own).toContain("tray.jpg");
    const fallback = renderSection(hero_menu, hero_menu.defaultProps);
    expect(fallback).toContain("box16.webp");
    const none = renderSection(hero_menu, { ...hero_menu.defaultProps, products_fallback: false });
    expect(none).not.toContain("<img");
  });

  it("marks the highlighted words and jumps to the menu", () => {
    const html = renderSection(hero_menu, hero_menu.defaultProps);
    expect(html).toContain('href="#menu"');
    expect(html).toMatch(/text-bk-primary[^>]*>بدقيقة</);
  });

  it("flows the words from the right for Arabic inside the LTR document", () => {
    expect(renderSection(hero_menu, hero_menu.defaultProps)).toMatch(/<h1 class="[^"]*flex-row-reverse/);
    const en = renderToStaticMarkup(
      <StoreBaseProvider base="">
        {React.createElement(hero_menu.render, { props: hero_menu.defaultProps, ctx: { ...ctxWith(), runtime: { ...runtime, locale: "en" } } })}
      </StoreBaseProvider>,
    );
    expect(en).not.toMatch(/<h1 class="[^"]*flex-row-reverse/);
  });
});

describe("reading side inside the LTR document", () => {
  const enCtx = (): SectionRenderContext => ({ ...ctxWith(), runtime: { ...runtime, locale: "en" } });
  const renderEn = <P,>(def: SectionDefinition<P>, props: NoInfer<P>): string =>
    renderToStaticMarkup(<StoreBaseProvider base="">{React.createElement(def.render, { props, ctx: enCtx() })}</StoreBaseProvider>);

  it("runs menu rows from the right in Arabic, and gives the tabs the reader's direction", () => {
    const ar = renderSection(menu_list, menu_list.defaultProps);
    expect(ar).toMatch(/data-menu-row="[^"]+"[^>]*class="[^"]*flex-row-reverse/);
    // A reversed scrolling bar would push its overflow where no swipe
    // reaches it, so the bar reads right to left instead.
    expect(ar).toMatch(/data-menu-tabs[^>]*class="[^"]*\[direction:rtl\]/);
    expect(ar).not.toMatch(/data-menu-tabs[^>]*class="[^"]*flex-row-reverse/);
    const en = renderEn(menu_list, menu_list.defaultProps);
    expect(en).not.toContain("flex-row-reverse");
    expect(en).toMatch(/data-menu-tabs[^>]*class="[^"]*\[direction:ltr\]/);
  });

  it("gives the box builder the reader's direction, so the box fills from the right in Arabic", () => {
    const ar = renderSection(box_builder, box_builder.defaultProps);
    expect(ar).toMatch(/data-box-meter[^>]*data-i18n-field/);
    expect(ar).toMatch(/id="box-builder"[^>]*><div class="[^"]*\[direction:rtl\]/);
    expect(ar).not.toContain("flex-row-reverse");
    const en = renderEn(box_builder, box_builder.defaultProps);
    expect(en).toMatch(/id="box-builder"[^>]*><div class="[^"]*\[direction:ltr\]/);
    expect(en).not.toContain("flex-row-reverse");
  });
});

describe("delivery_when", () => {
  it("renders nothing without the merchant's schedule, and nothing on the server", () => {
    expect(renderSection(delivery_when, delivery_when.defaultProps)).toBe("");
    // Chips are resolved after mount (the page is cached; "today" moves).
    const tenant = {
      id: "t1",
      store_config_v2: {
        commerce: { delivery_schedule: { enabled: true, windows: [{ id: "eve", days: ["sun"], from: "17:00", to: "20:00" }] } },
      },
    } as never;
    expect(renderSection(delivery_when, delivery_when.defaultProps, { tenant })).not.toContain("data-delivery-chip");
  });

  it("lays the chips out from the reader's side", () => {
    const options = [
      { date: "2026-11-29", window_id: "noon", from: "10:00", to: "13:00", offset: 0, weekday: "sun" as const },
      { date: "2026-11-30", window_id: "noon", from: "10:00", to: "13:00", offset: 1, weekday: "mon" as const },
    ];
    const chips = (locale: "ar" | "en") =>
      renderToStaticMarkup(<DeliveryChips tenantId="t1" options={options} selected={null} locale={locale} />);
    // Arabic: today on the right and the later days scrolling in from the
    // left (a reversed row would hide them), each chip reading from its right.
    expect(chips("ar")).toMatch(/data-delivery-chips[^>]*class="[^"]*\[direction:rtl\]/);
    expect(chips("ar")).not.toContain("flex-row-reverse");
    expect(chips("en")).not.toContain("[direction:rtl]");
  });

  it("says the day and the window the way people say them", () => {
    expect(deliveryDayLabel({ offset: 0, weekday: "sun" }, "ar")).toBe("اليوم");
    expect(deliveryDayLabel({ offset: 1, weekday: "mon" }, "ar")).toBe("باجر");
    expect(deliveryDayLabel({ offset: 2, weekday: "tue" }, "ar")).toBe("الثلاثاء");
    expect(deliveryTimeLabel({ from: "17:00", to: "20:00" }, "ar")).toBe("5 إلى 8 المسا");
    expect(deliveryTimeLabel({ from: "10:00", to: "13:00" }, "ar")).toBe("10 إلى 1 الظهر");
    expect(deliveryTimeLabel({ from: "10:00", to: "13:30" }, "en")).toBe("10 am–1:30 pm");
  });

  it("keeps a saved choice to the store it was made in", () => {
    const saved = { tenant_id: "t1", date: "2026-11-29", window_id: "eve" };
    expect(choiceFor(saved, "t1")).toEqual(saved);
    expect(choiceFor(saved, "t2")).toBeNull();
  });
});

describe("box_builder", () => {
  it("offers every box smallest first, each with its own category's pieces", () => {
    const sizes = resolveBoxes(ctxWith());
    expect(sizes.map((s) => s.slots)).toEqual([9, 16]);
    // Membership counts: the truffle is filed under gifts first.
    expect(sizes[0]?.pieces.map((p) => p.id)).toEqual(["baklava", "maamoul", "gone", "truffle"]);
    expect(sizes[0]?.pieces.find((p) => p.id === "gone")?.soldOut).toBe(true);
  });

  it("renders the empty box, the sizes and an add that waits for a full box", () => {
    const html = renderSection(box_builder, box_builder.defaultProps);
    expect(html.match(/data-slot="/g)).toHaveLength(9);
    expect(html).toContain("9 قطع");
    expect(html).toContain("16 قطعة");
    expect(html).toMatch(/data-box-add[^>]*disabled/);
    expect(html).toContain("باقي 9 قطع");
    expect(html).toMatch(/data-piece="gone"[^>]*disabled/);
  });

  it("sets the box beside its pieces on a wide screen", () => {
    const html = renderSection(box_builder, box_builder.defaultProps);
    expect(html).toMatch(/md:grid-cols-2[^"]*"><div data-box-side/);
    expect(html.indexOf("data-box-side")).toBeLessThan(html.indexOf("data-box-pieces"));
  });

  it("renders nothing until a product is a box with a piece to offer", () => {
    expect(renderSection(box_builder, box_builder.defaultProps, { products: [baklava, tray] })).toBe("");
    expect(renderSection(box_builder, box_builder.defaultProps, { products: [box9, gone] })).toBe("");
  });

  it("counts pieces the Arabic way", () => {
    expect(piecesLabel(9, "ar")).toBe("9 قطع");
    expect(piecesLabel(16, "ar")).toBe("16 قطعة");
    expect(piecesLabel(2, "ar")).toBe("قطعتين");
  });
});

describe("menu_list", () => {
  it("groups dishes by the store's category order, leaving out boxes and box pieces", () => {
    const { groups, hasBoxes } = resolveMenu(menu_list.defaultProps, ctxWith());
    expect(hasBoxes).toBe(true);
    expect(groups.map((g) => g.name)).toEqual(["صواني وكيك", "هدايا", "أصناف ثانية"]);
    expect(groups[0]?.rows.map((r) => r.id)).toEqual(["tray", "cake"]);
    expect(groups[0]?.rows[0]?.line).toBe("تكفي 6 أشخاص");
    expect(groups.flatMap((g) => g.rows).some((r) => r.id === "box9" || r.id === "baklava")).toBe(false);
  });

  it("lists the pieces too when the merchant asks", () => {
    const { groups } = resolveMenu({ ...menu_list.defaultProps, show_piece_categories: true }, ctxWith());
    expect(groups[0]?.name).toBe("قطع");
  });

  it("greys a sold-out dish and gives it no add", () => {
    const html = renderSection(menu_list, menu_list.defaultProps);
    expect(html).toMatch(/data-menu-row="cake" data-sold-out="true"/);
    expect(html).not.toContain('data-menu-add="cake"');
    expect(html).toContain('data-menu-add="tray"');
    expect(html).toContain("خلص اليوم");
    expect(html).toContain('id="menu"');
  });
});

describe("a box is bought only full", () => {
  const wrap = (node: React.ReactElement): string =>
    renderToStaticMarkup(<StoreBaseProvider base="">{node}</StoreBaseProvider>);

  it("knows a box by its slots and the category its pieces come from", () => {
    expect(isBoxProduct(box9)).toBe(true);
    expect(isBoxProduct(tray)).toBe(false);
    expect(isBoxProduct({ box_slots: 9, box_category_id: null })).toBe(false);
    expect(isBoxProduct({ box_slots: 0, box_category_id: PIECES })).toBe(false);
    expect(boxBuilderPath("box 9")).toBe("/?box=box%209#box-builder");
  });

  it("its catalogue card opens the builder on that box instead of adding it empty", () => {
    const html = wrap(<CatalogCard product={box9} locale="ar" />);
    expect(html).not.toContain("data-catalog-add");
    expect(html).toContain('href="/?box=box9#box-builder"');
    expect(html).toContain("عبّيها");
    // A dish still adds from its card.
    expect(wrap(<CatalogCard product={tray} locale="ar" />)).toContain("data-catalog-add");
  });

  it("the classic product card has no quick add for it", () => {
    expect(wrap(<SchneidersProductCard product={box9} locale="ar" />)).not.toContain("add_shopping_cart");
    expect(wrap(<SchneidersProductCard product={tray} locale="ar" />)).toContain("add_shopping_cart");
  });

  it("its page sends the shopper to the builder, with no add-to-cart button", () => {
    const html = renderSection(pdp_add_to_cart, pdp_add_to_cart.defaultProps, { product: box9 });
    expect(html).toContain("data-box-cta");
    expect(html).toContain('href="/?box=box9#box-builder"');
    expect(html).toContain("عبّي العلبة");
    expect(html).not.toContain("shopping_bag");
    // A dish keeps its add button.
    expect(renderSection(pdp_add_to_cart, pdp_add_to_cart.defaultProps, { product: tray })).toContain("shopping_bag");
  });
});

describe("the cart bar's count", () => {
  it("counts items the Arabic way", () => {
    expect(itemsLabel(1, "ar")).toBe("قطعة وحدة");
    expect(itemsLabel(2, "ar")).toBe("قطعتين");
    expect(itemsLabel(3, "ar")).toBe("3 قطع");
    expect(itemsLabel(10, "ar")).toBe("10 قطع");
    expect(itemsLabel(11, "ar")).toBe("11 قطعة");
    expect(itemsLabel(1, "en")).toBe("1 item");
    expect(itemsLabel(4, "en")).toBe("4 items");
  });
});

describe("the add button's own option list", () => {
  const dish = product("dish", {
    name: "كيكة",
    sold_by_variant: true,
    variants: [
      { id: "v-s", product_id: "dish", name: "صغيرة", price: 20000, stock_quantity: 3 },
      { id: "v-l", product_id: "dish", name: "كبيرة", price: 35000, stock_quantity: 3 },
    ],
  });
  const productRuntime = { ...runtime, page_id: "product" as const };

  it("knows a picker section from the page's sections", () => {
    expect(pickerOnPage({ page_section_types: ["pdp_gallery", "pdp_variants"] })).toBe(true);
    expect(pickerOnPage({ page_section_types: ["pdp_buy_box"] })).toBe(true);
    expect(pickerOnPage({ page_section_types: ["pdp_gallery", "pdp_add_to_cart"] })).toBe(false);
    expect(pickerOnPage({})).toBe(false);
  });

  it("is drawn only when the page has no picker, from the first paint", () => {
    const page = (types: string[]): PageConfig =>
      ({
        page_id: "product",
        sections: types.map((type) => ({
          id: type,
          type,
          enabled: true,
          base: type === "pdp_variants" ? pdp_variants.defaultProps : pdp_add_to_cart.defaultProps,
        })),
      }) as PageConfig;
    // The page hands each section its own runtime (RenderSection puts it
    // over the context's).
    const renderCtx = ctxWith({ product: dish });
    const html = (types: string[]): string =>
      renderToStaticMarkup(
        <StoreBaseProvider base="">
          <RenderPage page={page(types)} runtime={productRuntime} renderCtx={renderCtx} />
        </StoreBaseProvider>,
      );
    expect(html(["pdp_add_to_cart"])).toContain("<select");
    const withPicker = html(["pdp_variants", "pdp_add_to_cart"]);
    expect(withPicker).not.toContain("<select");
    expect(withPicker).toContain("كبيرة");
  });
});

describe("a quiet list on a wide screen", () => {
  const onProduct = { ...runtime, page_id: "product" as const };

  it("keeps to the page's buy column on a product page, and to the reading column elsewhere", () => {
    expect(narrowColumnClass({ ...onProduct, page_section_types: ["pdp_gallery", "pdp_add_to_cart", "accordion_richtext"] })).toContain(
      "max-w-[38rem]",
    );
    // The express box's column is wider, with its padding inside.
    expect(narrowColumnClass({ ...onProduct, page_section_types: ["pdp_express", "accordion_richtext"] })).toContain("max-w-2xl");
    // Not known (a section rendered on its own): today's width.
    expect(narrowColumnClass(onProduct)).toContain("max-w-2xl");
    expect(narrowColumnClass({ ...runtime, page_id: "faq", page_section_types: ["faq_contact_split"] })).toContain("max-w-2xl");
  });

  it("keeps 1rem at its sides on a computer: the page's own gutter there is wider than the column", () => {
    const outer = (html: string) => /<section class="([^"]+)"/.exec(html)?.[1]?.split(" ") ?? [];
    const quiet = { ...accordion_richtext.defaultProps, layout: "quiet" as const };
    for (const page_id of ["product", "faq"] as const) {
      const ctx = { runtime: { ...runtime, page_id } };
      const narrow = outer(renderSection(accordion_richtext, { ...quiet, column: true }, ctx));
      expect(narrow).toContain("px-4");
      expect(narrow.filter((c) => c.startsWith("lg:px-"))).toEqual(["lg:px-4"]);
      expect(outer(renderSection(accordion_richtext, quiet, ctx)).join(" ")).toContain("72rem");
    }
  });

  it("the quiet accordion takes that column only when asked", () => {
    const props = { ...accordion_richtext.defaultProps, layout: "quiet" as const, column: true };
    const ctx = { runtime: { ...onProduct, page_section_types: ["pdp_gallery", "pdp_add_to_cart", "accordion_richtext"] } };
    expect(renderSection(accordion_richtext, props, ctx)).toContain("max-w-[38rem]");
    expect(renderSection(accordion_richtext, { ...props, column: undefined }, ctx)).not.toContain("max-w-[38rem]");
  });
});
