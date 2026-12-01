// @vitest-environment jsdom
// The checkout's return pill names the window the shop set by the one rule
// its returns policy, its FAQ and the product page read (returnWindowDays):
// a whole number of days above 0. Any other stored window names none
// anywhere: a 7.5 once read «إرجاع خلال 7.5 يوم» here while the returns
// policy and the FAQ named no window.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { buildPolicyPage } from "@scheniders/shared/policy-pages";
import checkout_form from "./checkout_form";
import { IRAQ_CART, IRAQ_CHECKOUT_TENANT, IRAQ_DRAFT_CHECKOUT_FORM_BASE, pageCtx } from "./_cart-checkout-fixtures";
import { mountInStore, withCart } from "./_cart-checkout-test-utils";
import type { Tenant } from "./types";

/** The fixture store with its return window set to `window_days`. */
function shop(window_days: number): Tenant {
  const v2 = IRAQ_CHECKOUT_TENANT.store_config_v2;
  if (!v2) throw new Error("the fixture store has a config");
  return { ...IRAQ_CHECKOUT_TENANT, store_config_v2: { ...v2, commerce: { ...v2.commerce, returns_policy: { window_days } } } };
}

/** The checkout's words for a shop whose return window is `window_days`. */
function checkout(window_days: number, locale: "ar" | "en" = "ar"): string {
  const Form = checkout_form.render;
  const view = mountInStore(<Form props={IRAQ_DRAFT_CHECKOUT_FORM_BASE} ctx={pageCtx("checkout", locale, shop(window_days))} />);
  const text = view.container.textContent ?? "";
  cleanup();
  return text;
}

/** The returns policy the same shop's policy page shows. */
function returnsPolicy(window_days: number): string {
  return buildPolicyPage(
    "returns",
    { shopName: "متجر", commerce: { returns_policy: { window_days } }, whatsapp: null, phone: null },
    "ar",
  ).body_md;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}"))));
  withCart(IRAQ_CART);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  withCart([]);
});

describe("checkout_form — the return window", () => {
  it("names the window the shop set in whole days, the one its returns policy names", () => {
    expect(returnsPolicy(7)).toContain("تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.");
    expect(checkout(7)).toContain("إرجاع خلال 7 أيام");
    expect(checkout(7, "en")).toContain("7-day returns");
  });

  it("names no window where the returns policy names none: 7.5 days, 0 or less", () => {
    for (const days of [7.5, 0, -3]) {
      expect(returnsPolicy(days), String(days)).not.toContain("مدة الإرجاع");
      expect(checkout(days), String(days)).not.toContain("إرجاع خلال");
      expect(checkout(days, "en"), String(days)).not.toContain("returns");
    }
  });
});
