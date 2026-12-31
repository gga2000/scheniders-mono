// @vitest-environment jsdom
// The product page's stage: it asks for what is missing one thing at a time,
// adds exactly the piece that was picked, and opens the shop's answers
// beside the price.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useCart } from "../../helpers/cart-store";
import { StoreBaseProvider } from "../../helpers/store-context";
import type { Product, ProductVariant } from "../../types";
import piece_stage from "./piece_stage";

const runtime = { page_id: "product" as const, breakpoint: "mobile" as const, locale: "ar" as const, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") };
const tenant = { id: "77777777-7777-4777-8777-777777777777", business_name: "متجر", store_config: {} };

const variant = (colour: string, size: string, stock: number): ProductVariant => ({
  id: `${colour}-${size}`,
  name: `${colour} / ${size}`,
  price: colour === "كحلي" ? 48000 : 45000,
  image_url: `/${colour}.webp`,
  stock_quantity: stock,
  reserved_quantity: 0,
  option_values: { اللون: colour, المقاس: size },
});

// A new id each time: the picks are kept per product.
let n = 0;
const shirt = (more: Partial<Product> = {}): Product => ({
  id: `shirt-${++n}`,
  name: "قميص أبيض",
  price: 45000,
  stock_quantity: 0,
  reserved_quantity: 0,
  is_archived: false,
  image_url: "/front.webp",
  variants: [variant("أبيض", "S", 4), variant("أبيض", "M", 2), variant("كحلي", "S", 0), variant("كحلي", "M", 5)],
  ...more,
});

const plain = (more: Partial<Product> = {}) => shirt({ variants: [], stock_quantity: 9, ...more });

const screenOf = (width: number) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: Number(/min-width: (\d+)px/.exec(query)?.[1] ?? Infinity) <= width, addEventListener() {}, removeEventListener() {} }));

const open = (product: Product, props: Partial<typeof piece_stage.defaultProps> = {}) =>
  render(
    <StoreBaseProvider base="">
      {piece_stage.render({ props: { ...piece_stage.defaultProps, ...props }, ctx: { tenant: tenant as never, runtime, products: [product], categories: [], product } })}
    </StoreBaseProvider>,
  );

const bar = () => {
  const el = document.querySelector<HTMLElement>("[data-stage-bar] .t1-go");
  if (!el) throw new Error("no bar");
  return el;
};
const choose = (group: string, value: string) => fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name: value }));
const firstPhoto = () => document.querySelector("[data-at='0'] img")?.getAttribute("src");

beforeEach(() => {
  screenOf(1440);
  for (const observer of ["IntersectionObserver", "ResizeObserver"]) {
    vi.stubGlobal(observer, class {
      observe() {}
      disconnect() {}
    });
  }
  HTMLElement.prototype.scrollIntoView = () => {};
  HTMLElement.prototype.scrollTo = () => {};
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
  useCart.setState({ items: [] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("piece_stage", () => {
  it("asks for the colour, then the size, then adds that very piece", () => {
    const product = shirt();
    open(product);
    expect(bar().textContent).toContain("اختار اللون");
    choose("اللون", "كحلي");
    expect(bar().textContent).toContain("اختار المقاس");
    choose("المقاس", "M");
    expect(bar().textContent).toContain("ضيفها للسلة");
    expect(bar().textContent).toContain("48,000");
    fireEvent.click(bar());
    expect(useCart.getState().items).toMatchObject([{ product_id: product.id, variant_id: "كحلي-M", price: 48000, quantity: 1 }]);
    expect(bar().getAttribute("href")).toBe("/cart");
  });

  it("goes back to the button when another choice is made after adding", () => {
    open(shirt());
    choose("اللون", "أبيض");
    choose("المقاس", "S");
    fireEvent.click(bar());
    choose("المقاس", "M");
    expect(bar().textContent).toContain("ضيفها للسلة");
  });

  it("pressed too early on a computer, points at the open question and adds nothing", () => {
    open(shirt());
    choose("اللون", "أبيض");
    fireEvent.click(bar());
    expect(document.activeElement?.getAttribute("data-value")).toBe("S");
    expect(useCart.getState().items).toHaveLength(0);
  });

  it("pressed too early on a phone, asks in a sheet that knows the pick already made", () => {
    screenOf(390);
    open(shirt());
    choose("اللون", "كحلي");
    fireEvent.click(bar());
    within(screen.getByRole("dialog")).getByRole("button", { name: "كحلي", pressed: true });
  });

  it("a size with none left in the picked colour cannot be chosen", () => {
    open(shirt());
    choose("اللون", "كحلي");
    expect(document.querySelector("[data-value=S]")?.hasAttribute("disabled")).toBe(true);
  });

  it("the picked colour's own photo leads the others", () => {
    open(shirt());
    const before = firstPhoto();
    choose("اللون", "كحلي");
    expect(firstPhoto()).not.toBe(before);
    expect(decodeURIComponent(firstPhoto() ?? "")).toContain("/كحلي.webp");
  });

  it("a piece with nothing to choose is added at once, a sold-out one never", () => {
    open(plain());
    fireEvent.click(bar());
    expect(useCart.getState().items).toHaveLength(1);
    cleanup();
    open(plain({ stock_quantity: 0 }));
    expect(bar().hasAttribute("disabled")).toBe(true);
  });

  it("a shop's answer opens beside the price, and the focus comes back to its row", () => {
    open(plain(), { items: [{ title_i18n: { ar: "الدفع", en: "Payment" }, body_i18n: { ar: "نقداً من يوصلك الطلب.", en: "Cash on delivery." } }] });
    const row = screen.getByRole("button", { name: /الدفع/ });
    fireEvent.click(row);
    const sheet = screen.getByRole("dialog", { name: "الدفع" });
    expect(sheet.textContent).toContain("نقداً من يوصلك الطلب.");
    fireEvent.click(within(sheet).getByRole("button"));
    expect(document.activeElement).toBe(row);
  });

  it("a jeweller's paper writes the shop's answers out, the other looks open them on a press", () => {
    const items = [
      { title_i18n: { ar: "الدفع", en: "Payment" }, body_i18n: { ar: "نقداً من يوصلك الطلب.", en: "Cash on delivery." } },
      { title_i18n: { ar: "العناية", en: "Care" }, body_i18n: { ar: "امسحها بقطعة ناعمة. ".repeat(12), en: "Wipe it with a soft cloth." } },
    ];
    open(plain(), { scene: "lapis", items });
    const terms = [...document.querySelectorAll(".t1s-words [data-term]")];
    expect(terms.map((t) => t.querySelector("dt")?.textContent)).toEqual(["الدفع", "العناية"]);
    expect(terms[0].querySelector("dd")?.textContent).toBe("نقداً من يوصلك الطلب.");
    expect(terms.map((t) => t.hasAttribute("data-long"))).toEqual([false, true]);
    expect(screen.queryByRole("button", { name: /الدفع/ })).toBeNull();
    cleanup();
    open(plain(), { scene: "boxes", items });
    expect(document.querySelector("[data-term]")).toBeNull();
    screen.getByRole("button", { name: /الدفع/ });
  });

  it("a piece without a photo is shown by its name, once for a screen reader", () => {
    open(plain({ image_url: null }));
    expect(document.querySelector("[data-bare] [aria-hidden=true]")?.innerHTML).toContain("قميص");
    expect(screen.getAllByRole("heading", { name: "قميص أبيض" })).toHaveLength(1);
  });

  it("stands a shop's own first photo in the boxes room as a print, under the piece's name", () => {
    const own = plain({ gallery_urls: ["/back.webp"] });
    open(own, { scene: "boxes" });
    const [first, second] = document.querySelectorAll("[data-at]");
    expect(first.hasAttribute("data-print")).toBe(true);
    expect(first.querySelector("[aria-hidden=true]")?.innerHTML).toContain("قميص");
    expect(second.hasAttribute("data-print")).toBe(false);
    cleanup();
    open(own, { scene: "outfit" });
    expect(document.querySelector("[data-print]")).toBeNull();
  });
});
