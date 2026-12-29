// @vitest-environment jsdom
import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import definition from "./free_gift_strip";
import { GIFT_COPY, RETIRED_GIFT_COPY, withCurrentGiftCopy } from "./free_gift_strip.copy";
import { pageCtx } from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";
import { useCart } from "./helpers/cart-store";
import type { SectionRenderContext } from "./_types";
import { pagePicks } from "./index";
import type { Product } from "./types";

const musk: Product = { id: "musk", slug: "musk", name: "مسك أبيض", price: 25_000, image_url: "/musk.webp", stock_quantity: 4, category_id: null };
const commerce = { free_gift: { enabled: true, product_id: "musk", threshold_iqd: 50_000 } };
const oud = (quantity: number, product_id = "oud") => ({ product_id, variant_id: null, variant_name: null, name: "عود", price: 30_000, quantity, image_url: null });

beforeAll(async () => useCart.persist.rehydrate());
beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: true })));
afterEach(() => {
  cleanup();
  withCart([]);
  vi.unstubAllGlobals();
});

const Strip = definition.render;
function openCart(gift: Product | null = musk, locale: "ar" | "en" | "ku" = "ar") {
  const ctx = pageCtx("cart", locale);
  const withGift: SectionRenderContext = {
    ...ctx,
    tenant: { ...ctx.tenant, store_config_v2: { ...ctx.tenant.store_config_v2, commerce } },
    picked_products: gift ? [gift] : [],
  };
  return mountInStore(<Strip props={definition.defaultProps} ctx={withGift} />).container;
}
const box = (view: HTMLElement) => view.querySelector<HTMLElement>("[data-gift-box]");
/** The strip as it reads, without its style sheets. */
const says = (view: HTMLElement) => [...view.querySelectorAll("p")].map((p) => [...p.childNodes].filter((n) => n.nodeName !== "STYLE").map((n) => n.textContent).join("")).join(" | ");

describe("the free gift in the cart", () => {
  it("says what is left, then opens the box and names the gift", () => {
    withCart([oud(1)]);
    const view = openCart();
    expect(box(view)?.dataset.giftBox).toBe("shut");
    expect(says(view)).toContain("باقي 20,000 د.ع وتجيك هدية");

    act(() => withCart([oud(2)]));
    expect(box(view)?.dataset.giftBox).toBe("open");
    expect(says(view)).toBe("هديتك وصلت: مسك أبيض | تجي ويا طلبك");

    act(() => withCart([oud(1)]));
    expect(box(view)?.dataset.giftBox).toBe("shut");
  });

  it("moves for what the shopper does now, not for a cart remembered from before", () => {
    withCart([oud(2)]);
    const view = openCart();
    expect(box(view)?.className).not.toMatch(/\bmoves\b/);
    act(() => withCart([oud(1)]));
    expect(box(view)?.className).toMatch(/\bmoves\b/);
  });

  it("promises nothing the checkout would not add", () => {
    withCart([oud(1)]);
    expect(box(openCart(null))).toBeNull();
    cleanup();
    expect(box(openCart({ ...musk, stock_quantity: 0 }))).toBeNull();
    cleanup();
    // Already paid for in this cart: the checkout gives no second one.
    withCart([oud(1), oud(1, "musk")]);
    expect(box(openCart())).toBeNull();
  });

  it("speaks the shopper's language", () => {
    withCart([oud(2)]);
    expect(says(openCart(musk, "en"))).toBe("Your gift is here: مسك أبيض | Comes with your order");
    cleanup();
    expect(says(openCart(musk, "ku"))).toContain("دیارییەکەت گەیشت");
  });
});

it("asks for the gift's product wherever the strip stands", () => {
  const strip = { id: "s", type: "free_gift_strip" as const, enabled: true, base: definition.defaultProps };
  expect(pagePicks([strip], commerce)).toEqual(["musk"]);
  expect(pagePicks([strip], { free_gift: { ...commerce.free_gift, enabled: false } })).toEqual([]);
  expect(pagePicks([strip])).toEqual([]);
});

it("reads the words a strip was seeded with as today's, and keeps the merchant's own", () => {
  expect(withCurrentGiftCopy({ ...definition.defaultProps, ...RETIRED_GIFT_COPY })).toMatchObject(GIFT_COPY);
  const own = { ...definition.defaultProps, heading_i18n: { ar: "كمّل {remaining} وتربح" } };
  expect(withCurrentGiftCopy(own).heading_i18n).toEqual(own.heading_i18n);
});
