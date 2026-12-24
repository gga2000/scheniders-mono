// @vitest-environment jsdom
// The delivery line of the cart and the checkout before the shopper picks a
// governorate. When every governorate pays the same for this basket, that
// fee («مجاني» only when every one is free) and a total that counts it;
// otherwise the range, and a total before delivery. Never the platform's
// fallback for a shop with its own rates: a shop with 5,000 in every
// governorate and no default fee was told «مجاني» over 75,000, while its
// shipping policy said 5,000 and the checkout charged it.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent } from "@testing-library/react";
import { IRAQ_GOVERNORATES, type GovernorateShippingConfig } from "@scheniders/shared";
import { buildPolicyPage } from "@scheniders/shared/policy-pages";
import cart_summary, { type Props as CartSummaryProps } from "./cart_summary";
import checkout_order_summary, { type Props as OrderSummaryProps } from "./checkout_order_summary";
import checkout_form from "./checkout_form";
import { useCart } from "./helpers/cart-store";
import type { Tenant } from "./types";
import {
  IRAQ_CART,
  IRAQ_CHECKOUT_TENANT,
  IRAQ_DRAFT_CART_SUMMARY_BASE,
  IRAQ_DRAFT_CHECKOUT_FORM_BASE,
  IRAQ_DRAFT_ORDER_SUMMARY_BASE,
  pageCtx,
} from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";

/** The delivery screen's per-governorate answer with the default fee box
 *  left empty: 5,000 in every governorate, no default rate. */
const OWN_RATE_EVERYWHERE: GovernorateShippingConfig = {
  rates: Object.fromEntries(IRAQ_GOVERNORATES.map((g) => [g.code, { fee_iqd: 5000 }])),
};
/** Baghdad 4,000, every other governorate 6,000. */
const BY_GOVERNORATE: GovernorateShippingConfig = { default_rate: { fee_iqd: 6000 }, rates: { BG: { fee_iqd: 4000 } } };

function shop(shipping: GovernorateShippingConfig): Tenant {
  const v2 = IRAQ_CHECKOUT_TENANT.store_config_v2;
  if (!v2) throw new Error("the fixture store has a config");
  return { ...IRAQ_CHECKOUT_TENANT, store_config_v2: { ...v2, commerce: { ...v2.commerce, shipping } } };
}

/** The page's words, spaces dropped: the rows' label and value run together. */
function words(container: HTMLElement): string {
  return (container.textContent ?? "").replace(/\s+/g, "");
}

/** The order each WhatsApp link on the page sends, as the shop reads it. */
function whatsappOrders(container: HTMLElement): string[] {
  return [...container.querySelectorAll("a[href^='https://wa.me/']")].map(
    (a) => new URL(a.getAttribute("href") ?? "").searchParams.get("text") ?? "",
  );
}

function cartOrders(shipping: GovernorateShippingConfig, style: CartSummaryProps["style"]): string[] {
  const Summary = cart_summary.render;
  const props = { ...IRAQ_DRAFT_CART_SUMMARY_BASE, style };
  return whatsappOrders(mountInStore(<Summary props={props} ctx={pageCtx("cart", "ar", shop(shipping))} />).container);
}

function cart(shipping: GovernorateShippingConfig, props: CartSummaryProps = IRAQ_DRAFT_CART_SUMMARY_BASE): string {
  const Summary = cart_summary.render;
  return words(mountInStore(<Summary props={props} ctx={pageCtx("cart", "ar", shop(shipping))} />).container);
}

function summary(shipping: GovernorateShippingConfig, props: OrderSummaryProps = IRAQ_DRAFT_ORDER_SUMMARY_BASE): string {
  const Summary = checkout_order_summary.render;
  return words(mountInStore(<Summary props={props} ctx={pageCtx("checkout", "ar", shop(shipping))} />).container);
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}"))));
  vi.stubGlobal("fbq", vi.fn());
  withCart(IRAQ_CART);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  withCart([]);
});

describe("a shop with its own 5,000 in every governorate and no default fee, basket 128,500", () => {
  it("its shipping policy says 5,000 everywhere", () => {
    const policy = buildPolicyPage(
      "shipping",
      { shopName: "متجر", commerce: { shipping: OWN_RATE_EVERYWHERE }, whatsapp: null, phone: null },
      "ar",
    );
    expect(policy.body_md).toContain("أجرة التوصيل 5,000 د.ع لكل المحافظات.");
  });

  it("the cart says 5,000 and counts it in the total, in either style", () => {
    for (const style of [undefined, "soft"] as const) {
      const page = cart(OWN_RATE_EVERYWHERE, { ...IRAQ_DRAFT_CART_SUMMARY_BASE, style });
      expect(page, String(style)).toContain("التوصيل5,000د.ع");
      expect(page, String(style)).toContain("المجموع133,500د.ع");
      expect(page, String(style)).not.toContain("مجاني");
      cleanup();
    }
  });

  it("the checkout summary says the same before a governorate is picked, in either style", () => {
    for (const style of [undefined, "soft"] as const) {
      const page = summary(OWN_RATE_EVERYWHERE, { ...IRAQ_DRAFT_ORDER_SUMMARY_BASE, style });
      expect(page, String(style)).toContain("التوصيل5,000د.ع");
      expect(page, String(style)).toContain("المجموع133,500د.ع");
      expect(page, String(style)).not.toContain("مجاني");
      cleanup();
    }
  });

  it("the checkout's order button carries the same total before a governorate is picked", () => {
    const Form = checkout_form.render;
    const view = mountInStore(<Form props={IRAQ_DRAFT_CHECKOUT_FORM_BASE} ctx={pageCtx("checkout", "ar", shop(OWN_RATE_EVERYWHERE))} />);
    expect(view.container.querySelector('button[type="submit"]')?.textContent).toContain("133,500 د.ع");
  });

  it("the WhatsApp order from the cart and from the checkout counts the same 5,000 in its total, in either style", () => {
    const Form = checkout_form.render;
    for (const style of [undefined, "soft"] as const) {
      const fromCart = cartOrders(OWN_RATE_EVERYWHERE, style);
      cleanup();
      const props = { ...IRAQ_DRAFT_CHECKOUT_FORM_BASE, style };
      const fromCheckout = whatsappOrders(mountInStore(<Form props={props} ctx={pageCtx("checkout", "ar", shop(OWN_RATE_EVERYWHERE))} />).container);
      cleanup();
      expect(fromCart.length, String(style)).toBeGreaterThan(0);
      expect(fromCheckout.length, String(style)).toBeGreaterThan(0);
      for (const order of [...fromCart, ...fromCheckout]) {
        expect(order, String(style)).toContain("\nالمجموع: 133,500 د.ع");
        expect(order, String(style)).not.toContain("بدون التوصيل");
      }
    }
  });
});

describe("a shop whose governorates pay differently, before one is picked", () => {
  it("the cart shows the range and a total before delivery, in either style", () => {
    for (const style of [undefined, "soft"] as const) {
      const page = cart(BY_GOVERNORATE, { ...IRAQ_DRAFT_CART_SUMMARY_BASE, style });
      expect(page, String(style)).toContain("التوصيل4,000د.ع–6,000د.عيختلفحسبالمحافظة");
      expect(page, String(style)).toContain("المجموعبدونالتوصيل128,500د.ع");
      cleanup();
    }
  });

  it("the checkout summary shows the range and a total before delivery, then the picked governorate's fee", () => {
    for (const style of [undefined, "soft"] as const) {
      const props = { ...IRAQ_DRAFT_ORDER_SUMMARY_BASE, style };
      const before = summary(BY_GOVERNORATE, props);
      expect(before, String(style)).toContain("التوصيل4,000د.ع–6,000د.عيختلفحسبالمحافظة");
      expect(before, String(style)).toContain("المجموعبدونالتوصيل128,500د.ع");
      cleanup();
      act(() => useCart.setState({ governorate: "BA" }));
      const after = summary(BY_GOVERNORATE, props);
      expect(after, String(style)).toContain("التوصيل6,000د.ع");
      expect(after, String(style)).toContain("المجموع134,500د.ع");
      expect(after, String(style)).not.toContain("بدونالتوصيل");
      cleanup();
      act(() => useCart.setState({ governorate: null }));
    }
  });

  it("the checkout's order button names no total until a governorate is picked", () => {
    const Form = checkout_form.render;
    const view = mountInStore(<Form props={IRAQ_DRAFT_CHECKOUT_FORM_BASE} ctx={pageCtx("checkout", "ar", shop(BY_GOVERNORATE))} />);
    const submit = () => view.container.querySelector('button[type="submit"]')?.textContent ?? "";
    expect(submit()).not.toContain("د.ع");
    const governorate = view.container.querySelector<HTMLSelectElement>('select[name="governorate"]');
    if (!governorate) throw new Error("missing the governorate select");
    fireEvent.change(governorate, { target: { value: "BG" } });
    expect(submit()).toContain("132,500 د.ع");
  });

  it("the checkout's WhatsApp order marks its total before delivery until a governorate is picked, in either style", () => {
    // The order the shop gets on WhatsApp says what the summary says: no
    // 128,500 «المجموع» that leaves the fee out unmarked.
    const Form = checkout_form.render;
    for (const style of [undefined, "soft"] as const) {
      const props = { ...IRAQ_DRAFT_CHECKOUT_FORM_BASE, style };
      const view = mountInStore(<Form props={props} ctx={pageCtx("checkout", "ar", shop(BY_GOVERNORATE))} />);
      const before = whatsappOrders(view.container);
      expect(before.length, String(style)).toBeGreaterThan(0);
      for (const order of before) {
        expect(order, String(style)).toContain("\nالمجموع بدون التوصيل: 128,500 د.ع");
        expect(order, String(style)).not.toContain("\nالمجموع: ");
      }
      const governorate = view.container.querySelector<HTMLSelectElement>('select[name="governorate"]');
      if (!governorate) throw new Error("missing the governorate select");
      fireEvent.change(governorate, { target: { value: "BG" } });
      const after = whatsappOrders(view.container);
      expect(after.length, String(style)).toBeGreaterThan(0);
      for (const order of after) {
        expect(order, String(style)).toContain("\nالمجموع: 132,500 د.ع");
        expect(order, String(style)).toContain("\nالمحافظة: بغداد");
        expect(order, String(style)).not.toContain("بدون التوصيل");
      }
      cleanup();
      // The next style is another shopper: this one's tab keeps what they picked.
      window.sessionStorage.clear();
      act(() => useCart.setState({ governorate: null }));
    }
  });

  it("the cart's WhatsApp order marks its total before delivery, in either style", () => {
    for (const style of [undefined, "soft"] as const) {
      const orders = cartOrders(BY_GOVERNORATE, style);
      expect(orders.length, String(style)).toBeGreaterThan(0);
      for (const order of orders) {
        expect(order, String(style)).toContain("\nالمجموع بدون التوصيل: 128,500 د.ع");
        expect(order, String(style)).not.toContain("\nالمجموع: ");
      }
      cleanup();
    }
  });
});
