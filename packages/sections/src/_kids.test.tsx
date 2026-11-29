// @vitest-environment jsdom
// The Kids pieces: the age range badge and its numbers kept left to right,
// the grid by age (unranged products hide once an age is chosen), the age
// slider (hidden until a product has ages, arrow keys move one year), the
// size for the age marked and pre-picked from the store's reviewed chart,
// and gift wrap on the sheet and the cart lines.

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent } from "@testing-library/react";
import type { SizeChart } from "@scheniders/shared";
import { useCart } from "./helpers/cart-store";
import { useKidsAge } from "./helpers/kids-age-store";
import { kidsProducts, toKidsItem } from "./helpers/kids-items";
import { KidsPanel } from "./helpers/kids-panel.client";
import age_picker, { hasAgedProducts } from "./age_picker";
import { ageTicks } from "./age_picker.client";
import age_grid, { resolveAgeGrid } from "./age_grid";
import { countLine, visibleItems } from "./age_grid.client";
import cart_line_items from "./cart_line_items";
import { IRAQ_DRAFT_CART_LINES_BASE, pageCtx } from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";
import type { SectionRenderContext } from "./_types";
import type { Product } from "./types";

afterEach(() => {
  cleanup();
  withCart([]);
  useKidsAge.setState({ age: null });
});

function product(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name: `لعبة ${id}`,
    price: 25000,
    stock_quantity: 10,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://cdn.example.com/${id}.webp`,
    ...over,
  };
}

const blocks = product("blocks", { age_min_years: 2, age_max_years: 8, category_id: "toys" });
const rattle = product("rattle", { age_min_years: 0, age_max_years: 1, category_id: "baby" });
const plain = product("plain", { category_id: "toys" });
const shoes = product("shoes", {
  age_min_years: 1,
  age_max_years: 8,
  category_id: "wear",
  sold_by_variant: true,
  options: [{ name: "القياس", values: ["24", "26", "28"], option_type: "size" }],
  variant_summary: [
    { id: "v24", name: "24", price: 30000, option_values: { القياس: "24" }, available: 3, image_url: null },
    { id: "v26", name: "26", price: 30000, option_values: { القياس: "26" }, available: 2, image_url: null },
    { id: "v28", name: "28", price: 30000, option_values: { القياس: "28" }, available: 0, image_url: null },
  ],
});

const CHARTS: SizeChart[] = [
  {
    kind: "shoes",
    rows: [
      { age: 2, size: "22" },
      { age: 3, size: "24" },
      { age: 4, size: "26" },
      { age: 5, size: "28" },
    ],
  },
];

function ctxWith(over: Partial<SectionRenderContext> = {}): SectionRenderContext {
  return {
    ...pageCtx("home", "ar"),
    products: [blocks, rattle, plain, shoes],
    categories: [
      { id: "toys", name: "ألعاب", display_order: 1 },
      { id: "wear", name: "أحذية", display_order: 2 },
      { id: "baby", name: "للرضع", display_order: 3 },
    ] as SectionRenderContext["categories"],
    ...over,
  } as SectionRenderContext;
}

describe("kids items", () => {
  it("reads the ages, the size option and which sizes are left", () => {
    const item = toKidsItem(shoes);
    expect(item.range).toEqual({ min: 1, max: 8 });
    expect(item.options).toEqual([{ name: "القياس", values: ["24", "26", "28"], isSize: true }]);
    expect(item.variants.map((v) => [v.id, v.available])).toEqual([
      ["v24", true],
      ["v26", true],
      ["v28", false],
    ]);
    expect(toKidsItem(plain).range).toBeNull();
    expect(kidsProducts([product("box", { box_slots: 4 } as Partial<Product>), plain]).map((p) => p.id)).toEqual(["plain"]);
  });
});

describe("age_grid", () => {
  it("shows everything with no age, and only what fits once an age is chosen", () => {
    const { items, categories } = resolveAgeGrid(age_grid.defaultProps, ctxWith());
    expect(visibleItems(items, null, null).map((i) => i.id)).toEqual(["blocks", "rattle", "plain", "shoes"]);
    // A 2-year-old: the rattle is too young and the unranged one hides.
    expect(visibleItems(items, 2, null).map((i) => i.id)).toEqual(["blocks", "shoes"]);
    expect(visibleItems(items, 2, "wear").map((i) => i.id)).toEqual(["shoes"]);
    expect(categories.map((c) => c.id)).toEqual(["toys", "wear", "baby"]);
    expect(countLine(2, 2, "ar")).toContain("سنتين");
    expect(countLine(4, null, "ar")).toContain("4");
  });

  it("draws the age badge with its numbers left to right", () => {
    const Grid = age_grid.render;
    const view = mountInStore(<Grid props={age_grid.defaultProps} ctx={ctxWith()} />).container;
    const badge = view.querySelector('[data-kids-card="blocks"] [data-kids-age-badge]');
    expect(badge?.querySelector('bdi[dir="ltr"]')?.textContent).toBe("2–8");
    expect(badge?.textContent).toContain("سنين");
  });
});

describe("Arabic reading order", () => {
  // jsdom has no modal dialogs; the sheet only needs `open` to flip.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function close() {
      this.open = false;
    };
  });

  it("lays every row out from the reader's side with a right-to-left box, never a reversed row", () => {
    const Grid = age_grid.render;
    const grid = mountInStore(<Grid props={age_grid.defaultProps} ctx={ctxWith()} />).container;
    expect(grid.querySelector("[data-kids-chips]")?.className).toContain("[direction:rtl]");
    fireEvent.click(grid.querySelector<HTMLButtonElement>('[data-kids-card="blocks"] button[aria-label]') as HTMLButtonElement);
    const Picker = age_picker.render;
    const picker = mountInStore(<Picker props={age_picker.defaultProps} ctx={ctxWith()} />).container;
    const panel = mountInStore(<KidsPanel item={toKidsItem(shoes)} age={4} charts={CHARTS} wrapPrice={null} locale="ar" />).container;
    for (const view of [grid, picker, panel, document.body]) expect(view.innerHTML).not.toContain("flex-row-reverse");
    expect(panel.querySelector("[data-kids-panel] .flex-wrap")?.className).toContain("[direction:rtl]");
    // English keeps the plain row.
    const en = mountInStore(<KidsPanel item={toKidsItem(shoes)} age={4} charts={CHARTS} wrapPrice={null} locale="en" />).container;
    expect(en.querySelector("[data-kids-panel] .flex-wrap")?.className).not.toContain("[direction:rtl]");
  });

  it("keeps the sheet's title and close button in view while it scrolls", () => {
    const Grid = age_grid.render;
    const view = mountInStore(<Grid props={age_grid.defaultProps} ctx={ctxWith()} />).container;
    fireEvent.click(view.querySelector<HTMLButtonElement>('[data-kids-card="blocks"] button[aria-label]') as HTMLButtonElement);
    const head = view.querySelector("[data-kids-sheet-head]");
    expect(head?.className).toContain("sticky");
    expect(head?.querySelector("h2")?.textContent).toBe("لعبة blocks");
  });

  it("staggers at most eight cards, so a long grid is not still popping in seconds later", () => {
    const many = Array.from({ length: 20 }, (_, i) => product(`p${i}`, { age_min_years: 1, age_max_years: 5 }));
    const Grid = age_grid.render;
    const view = mountInStore(<Grid props={age_grid.defaultProps} ctx={ctxWith({ products: many })} />).container;
    const delays = [...view.querySelectorAll<HTMLElement>("[data-kids-card]")].map((c) => c.style.getPropertyValue("--bk-kids-delay"));
    expect(delays[19]).toBe("480ms");
    expect(delays[8]).toBe(delays[19]);
  });
});

describe("age_picker", () => {
  it("renders nothing until a product carries its ages", () => {
    expect(hasAgedProducts({ products: [plain] })).toBe(false);
    expect(hasAgedProducts(ctxWith())).toBe(true);
    const Picker = age_picker.render;
    const empty = mountInStore(<Picker props={age_picker.defaultProps} ctx={ctxWith({ products: [plain] })} />).container;
    expect(empty.innerHTML).toBe("");
  });

  it("is a native slider: one year a step, and the age is kept for the visit", () => {
    const Picker = age_picker.render;
    const view = mountInStore(<Picker props={age_picker.defaultProps} ctx={ctxWith()} />).container;
    const range = view.querySelector<HTMLInputElement>('input[type="range"]');
    if (!range) throw new Error("no slider");
    expect(range.step).toBe("1");
    expect(range.max).toBe(String(age_picker.defaultProps.max_age));
    expect(range.getAttribute("dir")).toBe("rtl");
    fireEvent.change(range, { target: { value: "5" } });
    expect(useKidsAge.getState().age).toBe(5);
    expect(view.querySelector("[data-kids-all-ages]")).not.toBeNull();
    expect(ageTicks(12)).toEqual([0, 3, 6, 9, 12]);
  });
});

describe("the kids panel", () => {
  it("marks the size for the age from the store's chart and picks it", () => {
    const view = mountInStore(<KidsPanel item={toKidsItem(shoes)} age={4} charts={CHARTS} wrapPrice={null} locale="ar" />).container;
    const size26 = view.querySelector<HTMLButtonElement>('[data-kids-size="26"]');
    expect(size26?.getAttribute("aria-pressed")).toBe("true");
    expect(size26?.textContent).toContain("يناسبه");
    expect(view.querySelector("[data-kids-suggested]")?.textContent).toContain("4");
    // A size that is gone cannot be picked.
    expect(view.querySelector<HTMLButtonElement>('[data-kids-size="28"]')?.disabled).toBe(true);
    // No wrap switch while the store does not wrap.
    expect(view.querySelector("[data-kids-wrap]")).toBeNull();
  });

  it("suggests nothing without a chart, and the shopper's own pick is what is added", () => {
    const view = mountInStore(<KidsPanel item={toKidsItem(shoes)} age={4} charts={[]} wrapPrice={null} locale="ar" />).container;
    expect(view.querySelector("[data-kids-suggested]")).toBeNull();
    const size24 = view.querySelector<HTMLButtonElement>('[data-kids-size="24"]');
    if (!size24) throw new Error("no size 24");
    fireEvent.click(size24);
    fireEvent.click(view.querySelector<HTMLButtonElement>("[data-kids-add]") as HTMLButtonElement);
    expect(useCart.getState().items.map((i) => [i.product_id, i.variant_id])).toEqual([["shoes", "v24"]]);
  });

  it("adds a wrapped line at the wrap's price when the switch is on", () => {
    const view = mountInStore(<KidsPanel item={toKidsItem(blocks)} age={null} charts={[]} wrapPrice={2000} locale="ar" />).container;
    const wrap = view.querySelector<HTMLButtonElement>("[data-kids-wrap]");
    if (!wrap) throw new Error("no wrap switch");
    fireEvent.click(wrap);
    expect(wrap.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(view.querySelector<HTMLButtonElement>("[data-kids-add]") as HTMLButtonElement);
    const line = useCart.getState().items[0];
    expect(line?.gift_wrap).toBe(true);
    expect(line?.price).toBe(27000);
    expect(line?.line_key).toBe("wrap");
  });
});

describe("gift wrap on the cart lines", () => {
  const ctx = (enabled: boolean) => {
    const base = pageCtx("cart", "ar");
    return {
      ...base,
      tenant: {
        ...base.tenant,
        store_config_v2: { ...base.tenant.store_config_v2, commerce: { gift_wrap: { enabled, price_iqd: 2000 } } },
      },
    } as SectionRenderContext;
  };
  const line = { product_id: "blocks", variant_id: null, name: "لعبة blocks", price: 25000, quantity: 1, image_url: null };

  it("shows a switch per line only while the store wraps, and wraps the line", () => {
    const Lines = cart_line_items.render;
    withCart([line]);
    const off = mountInStore(<Lines props={IRAQ_DRAFT_CART_LINES_BASE} ctx={ctx(false)} />).container;
    expect(off.querySelector("[data-cart-wrap]")).toBeNull();
    cleanup();

    const view = mountInStore(<Lines props={IRAQ_DRAFT_CART_LINES_BASE} ctx={ctx(true)} />).container;
    const wrap = view.querySelector<HTMLButtonElement>("[data-cart-wrap]");
    if (!wrap) throw new Error("no wrap switch");
    fireEvent.click(wrap);
    expect(useCart.getState().items[0]).toMatchObject({ gift_wrap: true, gift_wrap_price: 2000, price: 27000, line_key: "wrap" });
    // Off again: back to the plain line at the plain price.
    fireEvent.click(view.querySelector<HTMLButtonElement>("[data-cart-wrap]") as HTMLButtonElement);
    expect(useCart.getState().items[0]).toMatchObject({ price: 25000 });
    expect(useCart.getState().items[0]?.gift_wrap).toBeUndefined();
  });
});
