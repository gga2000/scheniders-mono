// @vitest-environment jsdom
// An offer with its own picture on the product page: the photo, what both
// cost together, and one button that puts both in the cart.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "./index";
import { fixtureTenant, productRuntime } from "./_pdp-fixtures";
import type { SectionRenderContext } from "./_types";
import { useCart } from "./helpers/cart-store";
import { ProductBundlesRender } from "./product_bundles.client";
import type { Product } from "./types";

const product = (id: string, name: string, price: number, over: Partial<Product> = {}): Product =>
  ({ id, slug: id, name, price, image_url: `https://x.example/${id}.jpg`, stock_quantity: 5, ...over }) as Product;
const NAHRAIN = product("p1", "Nahrain", 25_000);
const DIJLA = product("p2", "Dijla", 28_000);
const OFFER = { id: "b1", product_ids: ["p1", "p2"], kind: "fixed", value: 8_000, image_url: "https://x.example/both.jpg" };

const page = (second: Product): SectionRenderContext =>
  ({
    tenant: { ...fixtureTenant, store_config_v2: { commerce: { bundles: [OFFER] } } },
    runtime: { ...productRuntime, locale: "ar" },
    product: NAHRAIN,
    products: [],
    picked_products: [second],
    categories: [],
  }) as unknown as SectionRenderContext;

afterEach(() => {
  cleanup();
  useCart.setState({ items: [] });
});

describe("an offer with its own picture", () => {
  it("leads with the photo and puts both products in the cart", () => {
    render(<ProductBundlesRender props={{}} ctx={page(DIJLA)} />);
    expect(screen.getByRole("img", { name: "Nahrain + Dijla" }).getAttribute("src")).toBe(OFFER.image_url);
    expect(screen.getByText("الاثنين سوا")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /ضيف الاثنين للسلة/ }));
    expect(useCart.getState().items.map((item) => [item.product_id, item.quantity])).toEqual([["p1", 1], ["p2", 1]]);
  });

  it("leaves the page when one of them is sold out", () => {
    const { container } = render(<ProductBundlesRender props={{}} ctx={page({ ...DIJLA, stock_quantity: 0 })} />);
    expect(container.innerHTML).toBe("");
  });
});
