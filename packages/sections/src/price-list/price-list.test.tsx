// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { PRICE_LIST_LOOKS, type PriceListEntry } from "@scheniders/shared";
import { useCart } from "../helpers/cart-store";
import type { PriceListOrderable } from "./order";
import type { PriceListSheet } from "./parts";
import { PriceListPicture } from "./price-list-picture";
import { RetailPriceList } from "./retail-list.client";
import { priceListCss } from "./styles";
import { WholesalePriceList } from "./wholesale-list.client";

vi.mock("../helpers/pixels", () => ({ trackPixel: vi.fn() }));

const entry = (id: string, name: string, over: Partial<PriceListEntry> = {}): PriceListEntry => ({
  id, name, price: 29750, detail: "100 مل", from: false, was: null, image: null, category: null, soldOut: false, minPieces: null, sell_unit: null, unit_step: null, ...over,
});
const thing = (over: Partial<PriceListOrderable> = {}): PriceListOrderable => ({ href: "/products/envoy", price: 29750, left: 3, variants: [], box: false, ...over });
const sheet = (entries: PriceListEntry[], over: Partial<PriceListSheet> = {}): PriceListSheet => ({
  look: "shanasheel", kind: "retail", locale: "ar", shop: { name: "عطور الرافدين", logo: null }, day: "24 كانون الأول", entries, fontClass: "", ...over,
});
const tap = (name: string) => act(() => fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.open = false; };
  localStorage.clear();
  act(() => { useCart.getState().clearCart(); void useCart.persist.rehydrate(); });
});
afterEach(() => cleanup());

describe("the store's list", () => {
  it("adds to the store's own cart and carries the shopper to the order", () => {
    render(<RetailPriceList sheet={sheet([entry("a", "إنفوي")])} products={{ a: thing({ tiers: [{ min_quantity: 2, max_quantity: null, price: 25000 }] }) }} />);
    expect(screen.queryByRole("link", { name: /اطلب/ })).toBeNull();
    tap("ضيف إنفوي");
    tap("ضيف إنفوي");
    expect(useCart.getState().items).toMatchObject([{ product_id: "a", variant_id: null, quantity: 2, price: 25000, base_price: 29750 }]);
    const bar = screen.getByRole("link", { name: /اطلب قطعتين/ });
    expect(bar.getAttribute("href")).toBe("/checkout");
    expect(bar.textContent).toContain("50,000");
  });

  it("never lets a count pass what is in stock", () => {
    render(<RetailPriceList sheet={sheet([entry("a", "إنفوي")])} products={{ a: thing({ left: 1 }) }} />);
    tap("ضيف إنفوي");
    expect(screen.getByRole("button", { name: "ضيف إنفوي" })).toHaveProperty("disabled", true);
  });

  it("asks which size, and adds that one at its own price", () => {
    const shirt = thing({ variants: [{ id: "s", name: "S", price: 18000, left: 2 }, { id: "m", name: "M", price: 20000, left: 0 }] });
    render(<RetailPriceList sheet={sheet([entry("b", "تيشيرت", { price: 18000, from: true })])} products={{ b: shirt }} />);
    const dialog = document.querySelector("dialog");
    if (!dialog) throw new Error("no size sheet");
    expect(within(dialog).getByText("خلص")).toBeTruthy();
    act(() => fireEvent.click(within(dialog).getByRole("button", { name: "ضيف تيشيرت S", hidden: true })));
    expect(useCart.getState().items).toMatchObject([{ product_id: "b", variant_id: "s", variant_name: "S", price: 18000 }]);
  });

  it("shows what ran out, without a way to add it", () => {
    render(<RetailPriceList sheet={sheet([entry("a", "إنفوي", { soldOut: true })])} products={{ a: thing({ left: 0 }) }} />);
    expect(screen.getByText("خلص")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the wholesale list", () => {
  const wholesale = sheet([entry("a", "إنفوي", { price: 21500, was: 29750, minPieces: 6 })], { kind: "wholesale", look: "menu" });

  it("sends the order to the shop on WhatsApp and leaves the store's cart alone", () => {
    render(<WholesalePriceList sheet={wholesale} products={{ a: thing() }} phone="07701234567" />);
    expect(screen.getByText("هاي الأسعار بس للي عنده هذا الرابط")).toBeTruthy();
    tap("ضيف إنفوي");
    const box = screen.getByRole("textbox", { name: "إنفوي" });
    act(() => fireEvent.change(box, { target: { value: "١٢" } }));
    act(() => fireEvent.blur(box));
    const href = screen.getByRole("link", { name: /دز الطلب على واتساب/ }).getAttribute("href") ?? "";
    expect(href).toMatch(/^https:\/\/wa\.me\/9647701234567\?text=/);
    expect(decodeURIComponent(href)).toContain("إنفوي ×12: 258,000 د.ع");
    expect(useCart.getState().items).toEqual([]);
  });

  it("reads and takes kilos for what is sold by weight", () => {
    const nuts = entry("n", "جوز", { price: 4000, detail: "لكل 250 غم", minPieces: 4, sell_unit: "kg", unit_step: 0.25 });
    render(<WholesalePriceList sheet={sheet([nuts], { kind: "wholesale", look: "menu" })} products={{ n: thing() }} phone="07701234567" />);
    expect(screen.getByText("من 1 كغم · لكل 250 غم")).toBeTruthy();
    tap("ضيف جوز");
    const box = screen.getByRole("textbox", { name: "جوز" }) as HTMLInputElement;
    expect([box.value, box.nextSibling?.textContent]).toEqual(["1", "كغم"]);
    const type = (value: string) => {
      act(() => fireEvent.change(box, { target: { value } }));
      const typed = box.value;
      act(() => fireEvent.blur(box));
      return [typed, box.value];
    };
    expect(type("١٢٫٥")).toEqual(["12.5", "12.5"]);
    expect(decodeURIComponent(screen.getByRole("link", { name: /دز الطلب/ }).getAttribute("href") ?? "")).toContain("جوز 12.5 كغم: 200,000 د.ع");
    expect(type("0.5")).toEqual(["0.5", "1"]);
    expect(type("9999")).toEqual(["9999", "2499.75"]);
  });

  it("is only for reading while the shop has no number", () => {
    render(<WholesalePriceList sheet={wholesale} products={{ a: thing() }} phone={null} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("a look", () => {
  it.each(PRICE_LIST_LOOKS)("%s lists every product, sold out ones too, and says whose list it is", (look) => {
    render(<RetailPriceList sheet={sheet([entry("a", "إنفوي"), entry("b", "فيوجن", { soldOut: true, category: "عطور" })], { look })} products={{ a: thing(), b: thing({ left: 0 }) }} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("عطور الرافدين");
    expect(document.querySelectorAll('a[href="/products/envoy"]')).toHaveLength(2);
    expect(screen.getByText("خلص")).toBeTruthy();
    tap("ضيف إنفوي");
    expect(useCart.getState().items).toMatchObject([{ product_id: "a", quantity: 1 }]);
  });

  it.each(PRICE_LIST_LOOKS)("%s says how wide its digits are, which keeps the order bar on one line", (look) => {
    expect(priceListCss(look)).toMatch(new RegExp(`\\.pl-${look}\\{[^}]*--digit:`));
  });

  it("brings its own rules to the store, and no other look's", () => {
    const css = priceListCss("hills");
    expect(css).toContain(".pl-hills");
    expect(PRICE_LIST_LOOKS.filter((look) => css.includes(`.pl-${look}`))).toEqual(["hills"]);
  });
});

describe("the picture", () => {
  const picture = (count: number, look: PriceListSheet["look"], kind: PriceListSheet["kind"] = "retail") =>
    renderToStaticMarkup(<PriceListPicture {...sheet(Array.from({ length: count }, (_, i) => entry(`p${i}`, `عطر ${i}`)), { look, kind })} qr="<svg data-qr></svg>" />);

  it.each(PRICE_LIST_LOOKS)("%s carries its day, its code and every price", (look) => {
    const html = picture(8, look);
    expect(html).toContain("24 كانون الأول");
    expect(html).toContain("data-qr");
    expect(html.match(/29,750/g)).toHaveLength(8);
  });

  it("fills the poster for any count from one to eight", () => {
    for (let count = 1; count <= 8; count++) {
      const spans = [...picture(count, "poster").matchAll(/data-span="(\d)"/g)].map((m) => Number(m[1]));
      expect(spans).toHaveLength(count);
      expect(spans.reduce((a, b) => a + b, 0) % 6).toBe(0);
    }
  });
});
