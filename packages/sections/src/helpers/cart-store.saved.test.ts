// @vitest-environment jsdom
import type { CartItem } from "@scheniders/shared";
import { beforeEach, expect, it, vi } from "vitest";

const line = (product_id: string) => ({ product_id, variant_id: null, name: product_id, price: 1000, quantity: 1 }) as CartItem;
const saved = () => JSON.parse(localStorage.getItem("scheniders-cart") ?? "null").state.items.map((i: CartItem) => i.product_id);

beforeEach(() => {
  vi.resetModules();
  localStorage.setItem("scheniders-cart", JSON.stringify({ state: { items: [line("first")] }, version: 0 }));
});

it("keeps the saved cart when a product is added before the page has read it in", async () => {
  const { useCart } = await import("./cart-store");
  expect(useCart.persist.hasHydrated()).toBe(false);
  useCart.getState().addItem(line("second"));
  expect(saved()).toEqual(["first", "second"]);
  // <CartHydrator> runs after that.
  await useCart.persist.rehydrate();
  expect(useCart.getState().items.map((i) => i.product_id)).toEqual(["first", "second"]);
});

it("keeps the saved cart when the governorate is chosen that early", async () => {
  const { useCart } = await import("./cart-store");
  useCart.getState().setGovernorate("BA");
  expect(saved()).toEqual(["first"]);
});
