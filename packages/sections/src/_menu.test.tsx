// The Menu pieces: the hero and its photo fallback, the delivery chips and
// their labels, the box builder's boxes and pieces, and the menu's groups.
// (Static markup only; this package has no DOM library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Category } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { deliveryDayLabel, deliveryTimeLabel, choiceFor } from "./helpers/delivery-choice";
import { piecesLabel } from "./helpers/menu-strings";
import hero_menu from "./hero_menu";
import delivery_when from "./delivery_when";
import box_builder, { resolveBoxes } from "./box_builder";
import menu_list, { resolveMenu } from "./menu_list";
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

  it("runs menu rows and the section tabs from the right in Arabic only", () => {
    const ar = renderSection(menu_list, menu_list.defaultProps);
    expect(ar).toMatch(/data-menu-row="[^"]+"[^>]*class="[^"]*flex-row-reverse/);
    expect(ar).toMatch(/data-menu-tabs[^>]*class="[^"]*flex-row-reverse|class="[^"]*flex-row-reverse[^"]*"[^>]*data-menu-tabs/);
    const en = renderEn(menu_list, menu_list.defaultProps);
    expect(en).not.toContain("flex-row-reverse");
  });

  it("reads the box count and the add button from the right in Arabic only", () => {
    const ar = renderSection(box_builder, box_builder.defaultProps);
    expect(ar).toMatch(/data-box-meter[^>]*data-i18n-field/);
    expect(ar).toMatch(/data-box-add[^>]*class="[^"]*flex-row-reverse|class="[^"]*flex-row-reverse[^"]*"[^>]*data-box-add/);
    expect(renderEn(box_builder, box_builder.defaultProps)).not.toContain("flex-row-reverse");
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

  it("says the day and the window the way people say them", () => {
    expect(deliveryDayLabel({ offset: 0, weekday: "sun" }, "ar")).toBe("اليوم");
    expect(deliveryDayLabel({ offset: 1, weekday: "mon" }, "ar")).toBe("باچر");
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
