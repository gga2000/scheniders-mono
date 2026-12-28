// @vitest-environment jsdom
// The row under a product's button: which parts it offers, and what a tap does.

import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useCart } from "../../../helpers/cart-store";
import { StoreBaseProvider } from "../../../helpers/store-context";
import type { SectionRenderContext, ShopShelves } from "../../../_types";
import type { Product } from "../../../types";
import desk_row, { resolveRow, type Props } from "./desk_row";
import setup_builder, { resolveParts } from "./setup_builder";

const good = (id: string, name: string, price: number, over: Partial<Product> = {}): Product =>
  ({ id, slug: id, name, price, image_url: `https://shop.example/${id}.jpg`, stock_quantity: 5, category_id: null, ...over }) as unknown as Product;
const HEADSET = good("headset", "سماعة كيمنك", 75_000);
const MOUSE = good("mouse", "ماوس خفيف", 49_000);
const KEYBOARD = good("keyboard", "كيبورد ميكانيك", 89_000);
const CHAIR = good("chair", "كرسي كيمنك", 320_000);
const MIC = good("mic", "مايك بث", 58_000);
const PAD = good("pad", "يدّة لاسلكية", 65_000);
const category = (id: string, name: string) => ({ id, name, slug: id, image_url: null });

function page(products: Product[], over: Partial<SectionRenderContext> = {}): SectionRenderContext {
  return {
    tenant: { id: "t1", slug: "shop", business_name: "متجر" },
    product: products[0],
    products,
    categories: [],
    category_product_ids: {},
    runtime: { page_id: "product", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z") },
    ...over,
  } as unknown as SectionRenderContext;
}
const props = (over: Partial<Props> = {}): Props => desk_row.schema.parse({ ...desk_row.defaultProps, ...over });
const offered = (ctx: SectionRenderContext, over: Partial<Props> = {}) => resolveRow(props(over), ctx).map((p) => p.id);

describe("what a product's page offers beside it", () => {
  it("one of every other kind: what costs no more than the product first, then the rest from the cheapest", () => {
    expect(offered(page([HEADSET, CHAIR, MOUSE, KEYBOARD, MIC]))).toEqual(["mouse", "mic", "keyboard", "chair"]);
  });

  it("never a second one of the product's own kind, told by its category or by its name", () => {
    const shelves = { categories: [category("audio", "صوتيات"), category("new", "وصل جديد")], category_product_ids: { audio: ["headset", "mic"], new: ["headset", "mouse"] } };
    expect(offered(page([HEADSET, MIC, MOUSE, KEYBOARD], shelves as unknown as ShopShelves))).toEqual(["mouse", "keyboard"]);
    expect(offered(page([HEADSET, good("buds", "سماعات بلوتوث", 30_000), good("cable", "سماعة سلك", 9_000), MOUSE, KEYBOARD]))).toEqual(["buds", "mouse", "keyboard"]);
  });

  it("nothing that has to be chosen first, is sold out or has no photo", () => {
    const colours = good("lamp", "لمبة", 10_000, { sold_by_variant: true });
    expect(offered(page([HEADSET, colours, good("pen", "قلم", 1_000, { stock_quantity: 0 }), good("mat", "فرشة", 5_000, { image_url: null }), MOUSE, MIC]))).toEqual(["mouse", "mic"]);
  });

  it("the merchant's own picks before them, and never the product itself", () => {
    expect(offered(page([HEADSET, MOUSE, KEYBOARD, CHAIR]), { product_ids: ["chair", "headset"] })).toEqual(["chair", "mouse", "keyboard"]);
  });

  it("reads the first of every kind, and only of a kind", () => {
    const shelves = { categories: [category("mice", "ماوسات"), category("offers", "عروض")], category_product_ids: { mice: ["m1", "m2", "m3"], offers: ["x1"] } } as unknown as ShopShelves;
    expect(desk_row.picks?.(props({ product_ids: ["own"] }), null, shelves)).toEqual(["own", "m1", "m2"]);
    expect(desk_row.picks?.(props())).toEqual([]);
  });
});

describe("the row under the button", () => {
  // The store reads the saved cart as it opens.
  beforeEach(async () => {
    window.localStorage.clear();
    await useCart.persist.rehydrate();
    useCart.setState({ items: [] });
  });
  afterEach(cleanup);

  const Row = desk_row.render as ComponentType<{ props: Props; ctx: SectionRenderContext }>;
  const show = (products: Product[]) =>
    render(
      <StoreBaseProvider base="">
        <Row props={props()} ctx={page(products)} />
      </StoreBaseProvider>,
    ).container;
  const add = (p: Product) => useCart.getState().addItem({ product_id: p.id, variant_id: null, name: p.name, variant_name: null, price: p.price, quantity: 1, image_url: null, base_price: p.price });
  const parts = () => screen.getAllByRole("listitem").map((li) => within(li).getByRole("link").getAttribute("href")?.replace("/products/", ""));
  const button = (p: Product) => screen.getByRole("button", { name: `ضيف ${p.name} للسلة` });

  it("a tap puts a part in the cart, the next one takes it out, and none of them moves", () => {
    const row = show([HEADSET, MOUSE, MIC, PAD, KEYBOARD]);
    const before = parts();
    expect(before).toEqual(["mouse", "mic", "pad"]);
    fireEvent.click(button(MIC));
    expect(button(MIC).getAttribute("aria-pressed")).toBe("true");
    expect(useCart.getState().items.map((i) => i.product_id)).toEqual(["mic"]);
    expect(row.textContent).toContain("بالسلة قطعة وحدة");
    expect(row.querySelector('a[href="/cart"]')?.textContent).toContain("58,000");
    expect(parts()).toEqual(before);
    fireEvent.click(button(MIC));
    expect(useCart.getState().items).toEqual([]);
    expect(row.querySelector('a[href="/cart"]')).toBeNull();
  });

  it("counts everything in the cart, the product of the page too", () => {
    add(HEADSET);
    const row = show([HEADSET, MOUSE, MIC]);
    fireEvent.click(button(MOUSE));
    expect(row.querySelector('a[href="/cart"]')?.textContent).toContain("124,000");
  });

  it("what the cart has makes room for the next part, and comes back when there is none", () => {
    add(MOUSE);
    show([HEADSET, MOUSE, MIC, PAD, KEYBOARD]);
    expect(parts()).toEqual(["mic", "pad", "keyboard"]);
    cleanup();
    show([HEADSET, MOUSE, MIC, PAD]);
    expect(parts()).toEqual(["mic", "pad", "mouse"]);
    expect(button(MOUSE).getAttribute("aria-pressed")).toBe("true");
  });

  it("needs two parts to say anything", () => {
    expect(show([HEADSET, MOUSE]).innerHTML).toBe("");
  });
});

describe("the builder over a shelf that opens on the shop's newest product", () => {
  const goods = (n: number) => ["شاشة", "ماوس", "كيبورد", "كرسي", "مايك", "يدّة"].slice(0, n).map((name, i) => good(`p${i}`, name, 10_000));
  const order = (products: Product[], shelf: Product) => resolveParts({ ...setup_builder.defaultProps, items: [] }, page([shelf, ...products.filter((p) => p !== shelf)], { product: undefined, categories: products.map((p) => category(`c-${p.id}`, p.name)), category_product_ids: Object.fromEntries(products.map((p) => [`c-${p.id}`, [p.id]])) } as unknown as Partial<SectionRenderContext>)).map((part) => part.options[0].id);

  it("keeps that product out of its last row", () => {
    const six = goods(6);
    expect(order(six, six[5])).toEqual(["p5", "p0", "p1", "p2", "p3", "p4"]);
    expect(order(goods(3), goods(3)[2])[0]).toBe("p2");
  });

  it("reads the newest by its date, not by its place in the shop's own order", () => {
    const five = goods(5).map((product, i) => ({ ...product, created_at: `2026-12-2${i}T10:00:00Z` }));
    expect(order(five, five[0])).toEqual(["p4", "p0", "p1", "p2", "p3"]);
    // The shelf puts what is sold out at its end.
    const soldOut = five.map((product, i) => (i === 4 ? { ...product, stock_quantity: 0 } : product));
    expect(order(soldOut, soldOut[0])).toEqual(["p3", "p0", "p1", "p2"]);
  });

  it("changes nothing where it stands higher, or where there is one row", () => {
    const six = goods(6);
    expect(order(six, six[1])).toEqual(["p0", "p1", "p2", "p3", "p4", "p5"]);
    const two = goods(2);
    expect(order(two, two[1])).toEqual(["p0", "p1"]);
  });
});
