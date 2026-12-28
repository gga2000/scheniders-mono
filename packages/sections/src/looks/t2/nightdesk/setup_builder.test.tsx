// @vitest-environment jsdom
// «ركّب مكتبك»: which parts stand on the desk, how each is opened, swapped or
// left out, and what the one button puts in the cart.

import { act, type ComponentType } from "react";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useCart } from "../../../helpers/cart-store";
import { StoreBaseProvider } from "../../../helpers/store-context";
import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { NIGHT_PARTS } from "./css";
import { resolveParts } from "./setup";
import setup_builder, { type Props } from "./setup_builder";

const good = (id: string, name: string, price: number, over: Partial<Product> = {}): Product =>
  ({ id, slug: id, name, price, image_url: `https://shop.example/${id}.jpg`, stock_quantity: 5, category_id: null, ...over }) as unknown as Product;
const MOUSE = good("mouse", "ماوس خفيف", 49_000);
const KEYBOARD = good("keyboard", "كيبورد ميكانيك", 89_000);
const CHAIR = good("chair", "كرسي كيمنك", 320_000);
const HEADSET = good("headset", "سماعة كيمنك", 75_000);
const BUDS = good("buds", "سماعة أذن", 30_000);
const MIC = good("mic", "مايك بث", 58_000);
const PAD = good("pad", "يدّة لاسلكية", 65_000);
const category = (id: string, name: string) => ({ id, name, slug: id, image_url: null });

/** A shop whose `filed` categories hold these products, by id. */
function shop(products: Product[], filed: Record<string, [name: string, ids: string[]]> = {}): SectionRenderContext {
  return {
    tenant: { id: "t1", slug: "shop", business_name: "متجر" },
    products,
    categories: Object.entries(filed).map(([id, [name]]) => category(id, name)),
    category_product_ids: Object.fromEntries(Object.entries(filed).map(([id, [, ids]]) => [id, ids])),
    runtime: { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z") },
  } as unknown as SectionRenderContext;
}
const props = (over: Partial<Props> = {}): Props => setup_builder.schema.parse({ ...setup_builder.defaultProps, ...over });
const standing = (ctx: SectionRenderContext, over: Partial<Props> = {}) => resolveParts(props(over), ctx).map((part) => part.options[0].id);
const Builder = setup_builder.render as ComponentType<{ props: Props; ctx: SectionRenderContext }>;
const show = (ctx: SectionRenderContext, over: Partial<Props> = {}) =>
  render(
    <StoreBaseProvider base="">
      <Builder props={props(over)} ctx={ctx} />
    </StoreBaseProvider>,
  );
const inCart = () => useCart.getState().items.map((i) => [i.product_id, i.quantity]);
// The total stands twice: under the parts on a phone, beside them on a computer.
const addAll = () => fireEvent.click(screen.getAllByRole("button", { name: /^ضيفهم كلهم/ })[0]);

beforeEach(async () => {
  localStorage.clear();
  useCart.setState({ items: [] });
  await act(async () => {
    await useCart.persist.rehydrate();
  });
});
afterEach(cleanup);

describe("which parts stand on the desk", () => {
  it("gives the large photo to the dearest of the shop's own kinds, and lays the rest out as a desk", () => {
    expect(standing(shop([MOUSE, HEADSET, KEYBOARD, CHAIR]))).toEqual(["chair", "keyboard", "mouse", "headset"]);
  });

  it("has the main parts of a shop that files them all under one name, and two mice are one part", () => {
    const goods = [CHAIR, PAD, HEADSET, MOUSE, MIC, good("screen", "شاشة 27 إنج", 310_000), good("mouse2", "ريزر ماوس", 60_000), good("pc", "تجميعة كاملة بكرت شاشة", 1_450_000), KEYBOARD];
    const ctx = shop(goods, { all: ["إكسسوارات", goods.slice(1).map((p) => p.id)], new: ["وصل جديد", ["chair"]] });
    expect(resolveParts(props(), ctx).map((part) => [part.label, ...part.options.map((o) => o.id)])).toEqual([
      ["الكيسة", "pc"],
      ["الشاشة", "screen"],
      ["الكيبورد", "keyboard"],
      ["الماوس", "mouse", "mouse2"],
      ["السماعة", "headset"],
      ["الكرسي", "chair"],
    ]);
  });

  it("keeps the merchant's own order", () => {
    const filed = { mice: ["ماوسات", ["mouse"]], chairs: ["كراسي", ["chair"]], audio: ["صوت", ["headset"]] } satisfies Record<string, [string, string[]]>;
    const items = ["mice", "chairs", "audio"].map((id) => ({ label_i18n: undefined, href: `/categories/${id}` })) as unknown as Props["items"];
    expect(standing(shop([MOUSE, CHAIR, HEADSET], filed), { items })).toEqual(["mouse", "chair", "headset"]);
  });

  it("says which products it shows, and none where it is not drawn", () => {
    expect(setup_builder.shows?.(props(), shop([MOUSE, KEYBOARD, CHAIR]))).toEqual(["chair", "keyboard", "mouse"]);
    expect(setup_builder.shows?.(props(), shop([MOUSE]))).toEqual([]);
    expect(show(shop([MOUSE])).container.innerHTML).toBe("");
  });
});

describe("a part of the desk", () => {
  const audio = shop([CHAIR, HEADSET, BUDS], { chairs: ["كراسي", ["chair"]], audio: ["صوت", ["headset", "buds"]] });
  const part = (name: string) => within(screen.getByRole("link", { name }).closest("li") as HTMLElement);

  it("opens its product from the name, and from the photo where there is nothing to swap", () => {
    const { container } = show(audio);
    const links = (id: string) => container.querySelectorAll(`.nd-part a[href="/products/${id}"]`);
    expect(links("chair")).toHaveLength(2);
    expect(links("headset")).toHaveLength(1);
    expect(part("كرسي كيمنك").queryByRole("button")).toBeNull();
  });

  it("swaps for the next one of its kind, and opens that one", () => {
    show(audio);
    fireEvent.click(screen.getByRole("button", { name: "بدّل صوت" }));
    expect(part("سماعة أذن").getByRole("switch").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("link", { name: "سماعة كيمنك" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "بدّل صوت" }));
    expect(screen.getByRole("link", { name: "سماعة كيمنك" }).getAttribute("href")).toBe("/products/headset");
  });

  it("is as the shopper left it when they come back from reading about one", () => {
    const desk = shop([CHAIR, HEADSET, BUDS, MOUSE], { seats: ["كراسي", ["chair"]], sound: ["سماعات", ["headset", "buds"]] });
    const first = show(desk);
    fireEvent.click(screen.getByRole("button", { name: "بدّل سماعات" }));
    fireEvent.click(screen.getByRole("switch", { name: "شيل الماوس" }));
    first.unmount();
    show(desk);
    expect(screen.getByRole("link", { name: "سماعة أذن" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "رجّع الماوس" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getAllByText("قطعتين")).toHaveLength(2);
  });
});

describe("the one button", () => {
  const phones = shop([CHAIR, HEADSET, BUDS], { seat: ["كرسي", ["chair"]], phones: ["سماعة", ["headset", "buds"]] });

  it("adds every part that is on, then only what the cart does not have", () => {
    show(phones);
    addAll();
    expect(inCart()).toEqual([["chair", 1], ["headset", 1]]);
    expect(screen.getAllByRole("link", { name: "صاروا بالسلة" })[0].getAttribute("href")).toBe("/cart");
    fireEvent.click(screen.getByRole("button", { name: "بدّل سماعة" }));
    addAll();
    expect(inCart()).toEqual([["chair", 1], ["headset", 1], ["buds", 1]]);
  });

  // The desk remembers what was left out, by part: these two have parts of their own.
  it("offers the parts again once they left the cart", () => {
    show(shop([CHAIR, KEYBOARD]));
    addAll();
    expect(screen.queryByRole("button", { name: /^ضيفهم كلهم/ })).toBeNull();
    act(() => useCart.getState().removeItem("keyboard", null));
    addAll();
    expect(inCart()).toEqual([["chair", 1], ["keyboard", 1]]);
  });

  it("has nothing to add when every part is left out", () => {
    show(shop([MIC, PAD]));
    fireEvent.click(screen.getByRole("switch", { name: "شيل المايك" }));
    fireEvent.click(screen.getByRole("switch", { name: "شيل اليدّة" }));
    expect(screen.getAllByRole<HTMLButtonElement>("button", { name: /^ضيفهم كلهم/ }).every((b) => b.disabled)).toBe(true);
  });
});

describe("what the set costs", () => {
  // On a computer it is as large as its column allows, by the width of its own numbers; on a phone the button gives way, never the price.
  it("is sized by how wide it is, and keeps its room beside the button", () => {
    const sums = (price: number) => {
      const { container, unmount } = show(shop([good("rig", "تجميعة", price), MOUSE]));
      const all = [...container.querySelectorAll<HTMLElement>(".nd-sum")];
      const seen = all.map((sum) => ({ ems: Number(sum.style.getPropertyValue("--ems")), kept: sum.parentElement?.classList.contains("shrink-0") }));
      unmount();
      return seen;
    };
    const [thousands] = sums(151_000);
    const millions = sums(12_051_000);
    expect(millions).toHaveLength(2);
    for (const sum of millions) expect(sum).toEqual({ ems: expect.any(Number), kept: true });
    expect(millions[0].ems).toBeGreaterThan(thousands.ems);
    expect(NIGHT_PARTS).toMatch(/\.nd-sum\{font-size:min\(56px,calc\(\(100cqi .*var\(--ems\)/);
  });
});
