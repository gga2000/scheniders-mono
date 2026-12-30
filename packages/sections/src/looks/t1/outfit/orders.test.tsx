// @vitest-environment jsdom
// The order form's title stands in two lines on the wall. Its size is worked
// out for words of eight letters, so a longer one would run into the outfit.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import type { LocaleCode } from "@scheniders/shared";
import checkout_form from "../../../checkout_form";
import { IRAQ_CART, IRAQ_DRAFT_CHECKOUT_FORM_BASE, pageCtx } from "../../../_cart-checkout-fixtures";
import { mountInStore, withCart } from "../../../_cart-checkout-test-utils";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}"))));
});
afterEach(() => {
  cleanup();
  withCart([]);
  vi.unstubAllGlobals();
});

it.each<LocaleCode>(["ar", "en", "ku"])("the form's title has two words of at most eight letters (%s)", (locale) => {
  withCart(IRAQ_CART);
  const { container } = mountInStore(<checkout_form.render props={{ ...IRAQ_DRAFT_CHECKOUT_FORM_BASE, style: "soft", look_id: "t1_outfit" }} ctx={pageCtx("checkout", locale)} />);
  const words = container.querySelector("h1")?.textContent?.trim().split(/\s+/) ?? [];
  expect(words).toHaveLength(2);
  expect(Math.max(...words.map((word) => [...word].length))).toBeLessThanOrEqual(8);
});
