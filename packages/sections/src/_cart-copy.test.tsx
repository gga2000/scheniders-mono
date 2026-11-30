// @vitest-environment jsdom
// The cart page in the checkout's voice. A store keeps the words its
// template was seeded with (templates bake section defaults into the
// config), so a cart seeded before this rewrite still holds «سلتك فارغة —
// تابع التسوّق.», «متابعة الدفع» and «متابعة»: rendered as the store renders
// it (RenderSection), those read as today's words, one language at a time,
// and text the merchant wrote shows as written. The cart's own lines say
// how the shopper pays and how many pieces they hold the way the thank-you
// page and the order tracker do. The way on to the checkout waits for
// something in the cart: the summary's button is disabled and a sticky
// bar's button to the checkout is not there, on the cart page and on a
// product page alike. The bar keeps its WhatsApp or call button meanwhile,
// as the bar's one button; with neither there is no bar.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import type { CartItem, LocaleCode, SectionInstance } from "@scheniders/shared";
import type { Tenant } from "./types";
import { getSection, RenderSection } from "./index";
import {
  IRAQ_CART,
  IRAQ_CHECKOUT_TENANT,
  IRAQ_DRAFT_CART_LINES_BASE,
  IRAQ_DRAFT_CART_STICKY_BASE,
  IRAQ_DRAFT_CART_SUMMARY_BASE,
  LONG_TITLE_LINE,
} from "./_cart-checkout-fixtures";
import { FIXTURE_NOW } from "./_pdp-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}"))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  withCart([]);
});

/** A cart-page section (or, with `page`, one on that page) as the store
 *  renders it: today's defaults under the stored base, read through
 *  RenderSection, for a store whose WhatsApp and call number is
 *  07779703832 unless `tenant` says otherwise. */
function renderStored(
  type: string,
  base: Record<string, unknown>,
  locale: LocaleCode = "ar",
  page: "cart" | "product" = "cart",
  tenant: Tenant = IRAQ_CHECKOUT_TENANT,
): HTMLElement {
  const def = getSection(type);
  if (!def) throw new Error(`no section ${type}`);
  const instance: SectionInstance = {
    id: `s-${type}`,
    type,
    enabled: true,
    base: { ...(def.defaultProps as Record<string, unknown>), ...base },
  };
  const runtime = {
    page_id: page,
    breakpoint: "mobile" as const,
    locale,
    audience_segments: [],
    ab_test_arms: {},
    now: FIXTURE_NOW,
  };
  const { container } = mountInStore(
    <RenderSection instance={instance} runtime={runtime} renderCtx={{ tenant, products: [], categories: [] }} />,
  );
  return container;
}

const CHECKOUT_LINK = 'a[href="/s/fixture-store/checkout"]';
/** The store's WhatsApp, 07779703832, as every WhatsApp button opens it. */
const STORE_WHATSAPP = "https://wa.me/9647779703832";

/** A store shoppers have no number to reach on: no WhatsApp, no call number. */
const NO_NUMBER_TENANT: Tenant = {
  ...IRAQ_CHECKOUT_TENANT,
  contact_phone: null,
  store_config: {},
  store_config_v2: { ...IRAQ_CHECKOUT_TENANT.store_config_v2, commerce: { shipping: { default_rate: { fee_iqd: 0 } } } },
};

function linkText(container: HTMLElement): string {
  return container.querySelector(CHECKOUT_LINK)?.textContent ?? "";
}

/** Where each link in the sticky bar goes, in order. */
function barLinks(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[role="region"] a')].map((a) => a.getAttribute("href") ?? "");
}

describe("a cart page seeded before the rewrite, as shoppers see it", () => {
  it("the empty cart says «ماكو شي بسلتك.», in English too", () => {
    withCart([]);
    expect(renderStored("cart_line_items", IRAQ_DRAFT_CART_LINES_BASE).querySelector("h1")?.textContent).toBe(
      "ماكو شي بسلتك.",
    );
    cleanup();
    expect(renderStored("cart_line_items", IRAQ_DRAFT_CART_LINES_BASE, "en").querySelector("h1")?.textContent).toBe(
      "Your cart is empty.",
    );
  });

  it("the way on to the checkout says «كمّل طلبك», on the summary and on the sticky bar", () => {
    withCart(IRAQ_CART);
    const summary = renderStored("cart_summary", IRAQ_DRAFT_CART_SUMMARY_BASE);
    expect(linkText(summary)).toBe("كمّل طلبك");
    expect(summary.textContent).not.toContain("متابعة");
    cleanup();
    expect(linkText(renderStored("sticky_cta_bar", IRAQ_DRAFT_CART_STICKY_BASE))).toBe("كمّل طلبك");
    cleanup();
    expect(linkText(renderStored("cart_summary", IRAQ_DRAFT_CART_SUMMARY_BASE, "en"))).toBe("Finish your order");
    cleanup();
    expect(linkText(renderStored("sticky_cta_bar", IRAQ_DRAFT_CART_STICKY_BASE, "en"))).toBe("Finish your order");
  });

  it("one language at a time: the merchant's Arabic stays while the English moves on", () => {
    withCart(IRAQ_CART);
    const base = { ...IRAQ_DRAFT_CART_SUMMARY_BASE, checkout_label_i18n: { ar: "اطلب هسه", en: "Continue to checkout" } };
    expect(linkText(renderStored("cart_summary", base))).toBe("اطلب هسه");
    cleanup();
    expect(linkText(renderStored("cart_summary", base, "en"))).toBe("Finish your order");
  });

  it("words the merchant wrote show as written", () => {
    withCart([]);
    const own = { ar: "سلتك تنتظرك، شوف جديدنا", en: "Your bag is waiting" };
    expect(
      renderStored("cart_line_items", { ...IRAQ_DRAFT_CART_LINES_BASE, empty_state_message_i18n: own }).querySelector("h1")
        ?.textContent,
    ).toBe(own.ar);
    cleanup();
    withCart(IRAQ_CART);
    const sticky = { ...IRAQ_DRAFT_CART_STICKY_BASE, primary_label_i18n: { ar: "ادفع عند الباب", en: "Pay at the door" } };
    expect(linkText(renderStored("sticky_cta_bar", sticky))).toBe("ادفع عند الباب");
  });
});

describe("the way on to the checkout waits for something in the cart", () => {
  // A bar seeded with today's defaults (the five templates' product pages),
  // one still holding «متابعة» → /checkout (live cart and product pages),
  // and the soft style.
  const BARS: Array<[string, Record<string, unknown>]> = [
    ["today's defaults", {}],
    ["the stored «متابعة»", IRAQ_DRAFT_CART_STICKY_BASE],
    ["the soft bar", { style: "soft", secondary_display: "icon" }],
  ];

  it("with nothing in the cart no sticky bar offers «كمّل طلبك», on the cart page or a product page", () => {
    withCart([]);
    for (const page of ["cart", "product"] as const) {
      for (const [name, base] of BARS) {
        for (const locale of ["ar", "en"] as const) {
          const view = renderStored("sticky_cta_bar", base, locale, page);
          // The bar stays for the store's WhatsApp, its one link.
          expect(barLinks(view), `${name} on ${page}, ${locale}`).toEqual([STORE_WHATSAPP]);
          expect(view.textContent).not.toMatch(/كمّل طلبك|Finish your order/);
          cleanup();
        }
      }
    }
    // The cart summary's own button waits the same way.
    const summary = renderStored("cart_summary", IRAQ_DRAFT_CART_SUMMARY_BASE);
    expect(summary.querySelector(CHECKOUT_LINK)).toBeNull();
    expect(summary.querySelector("button[disabled]")?.textContent).toContain("كمّل طلبك");
  });

  it("the default bar on a product page keeps the store's WhatsApp, across the bar, while the cart is empty", () => {
    withCart([]);
    for (const [locale, label] of [
      ["ar", "تواصل"],
      ["en", "Chat"],
    ] as const) {
      const whatsapp = renderStored("sticky_cta_bar", {}, locale, "product").querySelector('[role="region"] a');
      expect(whatsapp?.getAttribute("href")).toBe(STORE_WHATSAPP);
      expect(whatsapp?.textContent).toBe(label);
      // The bar's one button spans it, as the order button does beside it.
      expect(whatsapp?.className.split(" ")).toContain("flex-1");
      cleanup();
    }
    // Once the cart holds something the order button is back beside it,
    // and takes the room.
    withCart(IRAQ_CART);
    const view = renderStored("sticky_cta_bar", {}, "ar", "product");
    expect(barLinks(view)).toEqual([STORE_WHATSAPP, "/s/fixture-store/checkout"]);
    expect(view.querySelector(`a[href="${STORE_WHATSAPP}"]`)?.className.split(" ")).not.toContain("flex-1");
  });

  it("a call button stays the same way", () => {
    withCart([]);
    const call = { secondary_kind: "call", secondary_label_i18n: { ar: "اتصل", en: "Call" } };
    const view = renderStored("sticky_cta_bar", call, "ar", "product");
    expect(barLinks(view)).toEqual(["tel:+9647779703832"]);
    expect(view.querySelector('[role="region"] a')?.getAttribute("aria-label")).toBe("اتصل");
  });

  it("the soft bar's WhatsApp square is a labelled button across the bar while the order button waits", () => {
    withCart([]);
    const soft = { style: "soft", secondary_display: "icon" };
    const view = renderStored("sticky_cta_bar", soft, "ar", "product");
    expect(view.querySelector('[data-sticky-secondary="icon"]')).toBeNull();
    const tile = view.querySelector('[data-sticky-secondary="button"]');
    expect(tile?.getAttribute("href")).toBe(STORE_WHATSAPP);
    expect(tile?.textContent).toBe("تواصل");
    expect(tile?.className.split(" ")).toContain("flex-1");
    cleanup();
    // Beside the order button it is the square again.
    withCart(IRAQ_CART);
    const full = renderStored("sticky_cta_bar", soft, "ar", "product");
    expect(full.querySelector('[data-sticky-secondary="icon"]')?.getAttribute("href")).toBe(STORE_WHATSAPP);
    expect(linkText(full)).toBe("كمّل طلبك");
  });

  it("a store with no WhatsApp or call number shows no bar until the cart holds something", () => {
    withCart([]);
    for (const page of ["cart", "product"] as const) {
      for (const [name, base] of BARS) {
        const view = renderStored("sticky_cta_bar", base, "ar", page, NO_NUMBER_TENANT);
        expect(view.querySelector('[role="region"]'), `${name} on ${page}`).toBeNull();
        cleanup();
      }
    }
    withCart(IRAQ_CART);
    expect(barLinks(renderStored("sticky_cta_bar", {}, "ar", "product", NO_NUMBER_TENANT))).toEqual([
      "/s/fixture-store/checkout",
    ]);
  });

  it("once the cart holds something, the bar takes the shopper on to the checkout, from a product page too", () => {
    withCart(IRAQ_CART);
    for (const [, base] of BARS) {
      expect(linkText(renderStored("sticky_cta_bar", base, "ar", "product"))).toBe("كمّل طلبك");
      cleanup();
      expect(linkText(renderStored("sticky_cta_bar", base, "en", "product"))).toBe("Finish your order");
      cleanup();
    }
  });

  it("a bar that scrolls to the order form, or links elsewhere, shows with an empty cart as before", () => {
    withCart([]);
    const order = { primary_kind: "scroll_to_form", primary_label_i18n: { ar: "اطلب الآن", en: "Order now" } };
    const scroll = renderStored("sticky_cta_bar", order, "ar", "product");
    expect(scroll.querySelector('[role="region"] button')?.textContent).toBe("اطلب الآن");
    cleanup();
    const browse = { primary_href: "/products", primary_label_i18n: { ar: "شوف المنتجات", en: "See the products" } };
    const link = renderStored("sticky_cta_bar", browse, "ar", "product");
    expect(link.querySelector('a[href="/s/fixture-store/products"]')?.textContent).toBe("شوف المنتجات");
  });
});

describe("the cart's own lines", () => {
  it("the summary says how the shopper pays in the thank-you page's words", () => {
    withCart(IRAQ_CART);
    const ar = renderStored("cart_summary", IRAQ_DRAFT_CART_SUMMARY_BASE).textContent ?? "";
    expect(ar).toContain("تدفع نقداً للمندوب، وما تدفع شي قبلها.");
    expect(ar).not.toMatch(/متاح|مسبق/);
    cleanup();
    const en = renderStored("cart_summary", IRAQ_DRAFT_CART_SUMMARY_BASE, "en").textContent ?? "";
    expect(en).toContain("You pay the courier in cash, nothing upfront.");
    expect(en).not.toContain("Cash on delivery available");
  });

  it("counts pieces the way the order tracker does, never «عنصر»", () => {
    const counts: Array<[number, string, string]> = [
      [1, "قطعة وحدة بسلتك", "1 item in your cart"],
      [2, "قطعتين بسلتك", "2 items in your cart"],
      [3, "3 قطع بسلتك", "3 items in your cart"],
      [11, "11 قطعة بسلتك", "11 items in your cart"],
    ];
    for (const [quantity, ar, en] of counts) {
      const line: CartItem = { ...LONG_TITLE_LINE, quantity };
      withCart([line]);
      const view = renderStored("cart_line_items", IRAQ_DRAFT_CART_LINES_BASE);
      expect(view.textContent).toContain(ar);
      expect(view.textContent).not.toMatch(/عنصر|عناصر/);
      cleanup();
      expect(renderStored("cart_line_items", IRAQ_DRAFT_CART_LINES_BASE, "en").textContent).toContain(en);
      cleanup();
    }
  });

  it("the sticky bar's total counts pieces the same way", () => {
    withCart(IRAQ_CART); // 2 + 1 pieces
    const bar = renderStored("sticky_cta_bar", { ...IRAQ_DRAFT_CART_STICKY_BASE, show_total: true });
    expect(bar.textContent).toContain("3 قطع");
    expect(bar.textContent).not.toContain("عنصر");
    cleanup();
    withCart([{ ...LONG_TITLE_LINE, quantity: 2 }]);
    expect(renderStored("sticky_cta_bar", { ...IRAQ_DRAFT_CART_STICKY_BASE, show_total: true }).textContent).toContain(
      "قطعتين",
    );
  });

  it("a line's remove button says «شيل»", () => {
    withCart([LONG_TITLE_LINE]);
    const buttons = [...renderStored("cart_line_items", IRAQ_DRAFT_CART_LINES_BASE).querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toContain("شيل");
    expect(buttons.map((b) => b.textContent)).not.toContain("إزالة");
  });

  it("the sticky bar's contact button with no label of its own is named as every contact button is", () => {
    withCart(IRAQ_CART);
    const unlabelled = { ...IRAQ_DRAFT_CART_STICKY_BASE, secondary_label_i18n: {} };
    const whatsapp = renderStored("sticky_cta_bar", unlabelled).querySelector('a[href^="https://wa.me/"]');
    expect(whatsapp?.getAttribute("aria-label")).toBe("راسلنا واتساب");
    cleanup();
    const call = renderStored("sticky_cta_bar", { ...unlabelled, secondary_kind: "call" }).querySelector('a[href^="tel:"]');
    expect(call?.getAttribute("aria-label")).toBe("اتصل بينا");
  });
});
