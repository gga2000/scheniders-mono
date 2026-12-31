// @vitest-environment jsdom
// The cart, the checkout and the thank-you page in a look's dress
// (looks/order-pages.tsx). A look only lays out the shared sections, so what
// is checked here is that every other store keeps them exactly as they are,
// and the few things that differ when a look is on: one order button, pieces
// in an empty cart, and the thank-you page standing on what was ordered.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";
import type { LocaleCode } from "@scheniders/shared";
import cart_line_items from "./cart_line_items";
import cart_summary from "./cart_summary";
import checkout_form from "./checkout_form";
import checkout_order_summary from "./checkout_order_summary";
import order_confirmation from "./order_confirmation";
import {
  EXPRESS_STASH,
  IRAQ_CART,
  IRAQ_DRAFT_CART_LINES_BASE,
  IRAQ_DRAFT_CART_SUMMARY_BASE,
  IRAQ_DRAFT_CHECKOUT_FORM_BASE,
  IRAQ_DRAFT_CONFIRMATION_BASE,
  IRAQ_DRAFT_ORDER_SUMMARY_BASE,
  pageCtx,
} from "./_cart-checkout-fixtures";
import { html, mountInStore, withCart } from "./_cart-checkout-test-utils";
import { FIXTURE_NOW } from "./_pdp-fixtures";
import { boxLines, posterLines } from "./helpers/fit";
import { emptyCartShowsPieces } from "./looks/order-pages";
import { lapisLook } from "./looks/t1/lapis";
import type { Product } from "./types";

const LOOK = "t1_outfit";
const SOFT = { style: "soft" as const };
/** A merchant's own line over the thanks, ended the way people end one. */
const OWN_WORDS = { show_call_card: false, eyebrow_i18n: { ar: "وصل طلبك إلنا.", en: "Your order is with us." } };

/** Each section of the order pages, drawn with a look or without one. */
const PARTS = {
  cart: (look?: string, locale: LocaleCode = "ar", products: Product[] = []) => (
    <cart_line_items.render props={{ ...IRAQ_DRAFT_CART_LINES_BASE, ...SOFT, look_id: look }} ctx={{ ...pageCtx("cart", locale), products }} />
  ),
  sum: (look?: string) => <cart_summary.render props={{ ...IRAQ_DRAFT_CART_SUMMARY_BASE, ...SOFT, look_id: look }} ctx={pageCtx("cart", "ar")} />,
  form: (look?: string) => <checkout_form.render props={{ ...IRAQ_DRAFT_CHECKOUT_FORM_BASE, ...SOFT, look_id: look }} ctx={pageCtx("checkout", "ar")} />,
  order: (look?: string) => <checkout_order_summary.render props={{ ...IRAQ_DRAFT_ORDER_SUMMARY_BASE, ...SOFT, look_id: look }} ctx={pageCtx("checkout", "ar")} />,
  thanks: (look?: string) => (
    <order_confirmation.render props={{ ...IRAQ_DRAFT_CONFIRMATION_BASE, ...SOFT, ...OWN_WORDS, look_id: look }} ctx={pageCtx("checkout_success", "ar", undefined, EXPRESS_STASH.number)} />
  ),
} as const;

const draw = (part: Parameters<typeof mountInStore>[0]) => mountInStore(part).container;
const answer = (body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body)));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: FIXTURE_NOW });
  vi.stubGlobal("fetch", vi.fn(answer({})));
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  withCart([]);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("who gets the dress", () => {
  for (const [name, part] of Object.entries(PARTS)) {
    it(`${name}: a look marks it for its stylesheet; no look, or one this deploy does not know, leaves it as it is`, () => {
      withCart(IRAQ_CART);
      const plain = draw(part());
      expect(plain.querySelector("[data-dressed]")).toBeNull();
      const before = html(plain);
      cleanup();
      expect(html(draw(part("t9_gone")))).toBe(before);
      cleanup();
      expect(draw(part(LOOK)).querySelector(`[data-dressed=${name}]`)).not.toBeNull();
    });
  }
});

describe("what a look puts beside the goods", () => {
  const goods = IRAQ_CART.map((line, i) => ({ ...line, image_url: `https://cdn.example.com/${i}.jpg` }));
  const twice = [...goods, { ...goods[0], line_key: "gift" }];

  it.each(["cart", "order"] as const)("%s: the look's scene, with each photo in the bag once; no other store gets one", async (name) => {
    withCart(twice);
    const dressed = draw(PARTS[name](LOOK));
    await waitFor(() => expect(dressed.querySelectorAll("[data-worn] img")).toHaveLength(goods.length));
    cleanup();
    const plain = draw(PARTS[name]());
    await new Promise((done) => setTimeout(done, 20));
    expect(plain.querySelector("[data-worn]")).toBeNull();
  });
});

describe("the checkout", () => {
  it("has one order button in a look: the form's own, which the look keeps at the bottom of the screen", () => {
    withCart(IRAQ_CART);
    expect(draw(PARTS.form()).querySelector("[data-order-bar]")).not.toBeNull();
    cleanup();
    const dressed = draw(PARTS.form(LOOK));
    expect(dressed.querySelector("[data-order-bar]")).toBeNull();
    expect(dressed.querySelectorAll("form [type=submit]")).toHaveLength(1);
  });
});

describe("an empty cart", () => {
  const product = (id: string, over: Partial<Product> = {}) =>
    ({ id, slug: id, name: id, price: 10_000, image_url: `https://cdn.example.com/${id}.jpg`, stock_quantity: 5, reserved_quantity: 0, ...over }) as unknown as Product;
  const shop = [product("gone", { stock_quantity: 0 }), product("a"), product("bare", { image_url: null }), product("b"), product("c"), product("d"), product("e")];
  const pieces = (view: HTMLElement) => [...view.querySelectorAll("[data-empty-pieces] a")].map((a) => a.getAttribute("href")?.split("/").pop());

  it("shows up to four pieces a shopper can buy, each with its photo", () => {
    const shown = new Set(pieces(draw(PARTS.cart(LOOK, "ar", shop))));
    expect([...shown]).toEqual(["a", "b", "c", "d"]);
  });

  it("stays the words and the button in a shop with nothing to show, and in every other store", () => {
    expect(pieces(draw(PARTS.cart(LOOK, "ar", shop.slice(0, 1))))).toEqual([]);
    cleanup();
    expect(pieces(draw(PARTS.cart(undefined, "ar", shop)))).toEqual([]);
  });

  it("asks the page for products only when a look will show them", () => {
    const cart = (look_id?: unknown) => [{ type: "cart_line_items", base: { look_id } }];
    expect(emptyCartShowsPieces(cart(LOOK))).toBe(true);
    for (const page of [cart(), cart("t9_gone"), cart(7), [{ type: "cart_line_items", base: null }], [{ type: "cart_summary", base: { look_id: LOOK } }], []]) {
      expect(emptyCartShowsPieces(page)).toBe(false);
    }
  });
});

describe("the thank-you page", () => {
  const line = (image?: string) => ({ ...EXPRESS_STASH.items[0], image });
  const bought = (images: (string | undefined)[], more: object = {}) =>
    window.sessionStorage.setItem("schn:last-order", JSON.stringify({ ...EXPRESS_STASH, ...more, items: images.map(line) }));
  const photos = (view: HTMLElement) => view.querySelectorAll("[data-thanks-pieces] img").length;

  it("stands on the photos of what was ordered: each once, four at most", () => {
    const photo = (i: number) => `https://cdn.example.com/${i}.jpg`;
    for (const [images, shown] of [[[photo(1)], 1], [[photo(1), photo(1), photo(2)], 2], [[1, 2, 3, 4, 5].map(photo), 4]] as const) {
      bought([...images]);
      const view = draw(PARTS.thanks(LOOK));
      expect(photos(view)).toBe(shown);
      expect(view.querySelector("[data-order-parcel]")).toBeNull();
      cleanup();
    }
  });

  it("stands on the parcel when the order has no photo, or was made in another browser", () => {
    for (const note of [() => bought([undefined]), () => window.sessionStorage.clear()]) {
      note();
      const view = draw(PARTS.thanks(LOOK));
      expect(photos(view)).toBe(0);
      expect(view.querySelector("[data-order-parcel] [data-parcel]")).not.toBeNull();
      cleanup();
    }
  });

  it("thanks the buyer by first name, with a two-word name kept whole", () => {
    for (const [name, greeting] of [["علي حسن", "شكراً علي"], ["عبد الله كاظم", "شكراً عبد الله"]] as const) {
      bought([undefined], { customer_name: name });
      expect(draw(PARTS.thanks(LOOK)).querySelector("h1")?.textContent?.trim()).toBe(greeting);
      cleanup();
    }
  });

  it("breaks the thanks where the thing a look prints them on needs it", () => {
    const thanks = "شكراً علي";
    const lines = (look: string) => {
      bought([undefined], { customer_name: "علي حسن" });
      const cut = [...draw(PARTS.thanks(look)).querySelectorAll<HTMLElement>("h1 [data-fit]")].map((line) => line.dataset.fit);
      cleanup();
      return cut;
    };
    expect(lines("t1_lapis")).toEqual(boxLines(thanks, lapisLook.titleShapes?.thanks?.t1_lapis ?? 0));
    expect(lines(LOOK)).toEqual(posterLines(thanks, 8));
    expect(lines("t1_lapis")).not.toEqual(lines(LOOK));
  });

  it("keeps the place of the check-your-details step, then says in the shop's words that the order arrived, and what is left", async () => {
    const own = { id: "o1", phone: "07712345678", address: null, is_gift: false, money: { total: 36_750, collect: 36_750 }, self_confirmed_at: null, can: { confirm: true, edit: true } };
    const step = (view: HTMLElement) => view.querySelector<HTMLElement>("[data-self-confirm]");
    vi.stubGlobal("fetch", vi.fn(answer({ orders: [own] })));

    bought([undefined], { order_id: "o1" });
    const plain = draw(PARTS.thanks());
    expect(step(plain)).toBeNull();
    await waitFor(() => expect(step(plain)?.dataset.selfConfirm).toBe("open"));
    const plainTitle = step(plain)?.querySelector("h2")?.textContent;
    cleanup();

    bought([undefined], { order_id: "o1" });
    const dressed = draw(PARTS.thanks(LOOK));
    expect(step(dressed)?.dataset.selfConfirm).toBe("waiting");
    await waitFor(() => expect(step(dressed)?.dataset.selfConfirm).toBe("open"));
    const title = step(dressed)?.querySelector("h2");
    expect(title?.textContent).toBe("وصل طلبك إلنا، بعد خطوة");
    expect(title?.textContent).not.toBe(plainTitle);
    // What is left to do moves to the next line as a whole.
    expect(title?.querySelector(".inline-block")?.textContent).toBe("بعد خطوة");
  });

  it("names a piece on the receipt in the words of the plain one, in parts a look can set apart", () => {
    const lines = (view: HTMLElement) => [...view.querySelectorAll("[data-recap-style=soft] li")].map((li) => li.textContent);
    const buy = () => window.sessionStorage.setItem("schn:last-order", JSON.stringify({ ...EXPRESS_STASH, items: [{ ...line(), variant: "أسود / 42" }] }));
    buy();
    const plain = lines(draw(PARTS.thanks()));
    cleanup();
    buy();
    const dressed = draw(PARTS.thanks(LOOK));
    expect(lines(dressed)).toEqual(plain);
    expect(dressed.querySelector("[data-recap-name]")?.textContent).toBe(line().name);
    expect(dressed.querySelector("[data-variant-size]")?.textContent).toBe("42");
  });
});
