// @vitest-environment jsdom
// Every product page tells the pixels which product is being looked at, with
// whichever section it sells.

import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { StoreBaseProvider } from "./helpers/store-context";
import pdp_add_to_cart from "./pdp_add_to_cart";
import pdp_buy_box from "./pdp_buy_box";
import type { Product } from "./types";

const runtime = { page_id: "product" as const, breakpoint: "mobile" as const, locale: "ar" as const, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") };
const tenant = { id: "77777777-7777-4777-8777-777777777777", business_name: "متجر", store_config: {} };
// A new id each time: a view is counted once per product.
const product = (id: string, more: Partial<Product> = {}): Product => ({ id, name: "عطر تجريبي", price: 25000, stock_quantity: 10, reserved_quantity: 0, is_archived: false, ...more });
const ctx = (p: Product) => ({ tenant: tenant as never, runtime, products: [], categories: [], product: p });
const addToCart = (p: Product) => React.createElement(pdp_add_to_cart.render, { props: pdp_add_to_cart.defaultProps, ctx: ctx(p) });
const buyBox = (p: Product) => React.createElement(pdp_buy_box.render, { props: pdp_buy_box.defaultProps, ctx: ctx(p) });

function viewsOf(...sections: React.ReactElement[]): unknown[] {
  const fbq = vi.fn();
  vi.stubGlobal("fbq", fbq);
  render(React.createElement(StoreBaseProvider, { base: "", children: null }, ...sections));
  return fbq.mock.calls
    .filter((c) => c[0] === "track" && c[1] === "ViewContent")
    .map((c) => (c[2] as { content_ids: string[]; value: number }))
    .map((d) => [d.content_ids[0], d.value]);
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("product view on a page that sells with pdp_add_to_cart", () => {
  it("is sent once, with the product and its price", () => {
    expect(viewsOf(addToCart(product("view-1")))).toEqual([["view-1", 25000]]);
  });

  it("is sent once when a buy box is on the page too", () => {
    const p = product("view-2");
    expect(viewsOf(addToCart(p), buyBox(p))).toEqual([["view-2", 25000]]);
  });

  it("is sent for a box, whose button opens the box builder", () => {
    expect(viewsOf(addToCart(product("view-3", { box_slots: 6 })))).toEqual([["view-3", 25000]]);
  });
});
