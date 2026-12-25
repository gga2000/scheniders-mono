// @vitest-environment jsdom
import type { CartItem } from "@scheniders/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const line = (product_id: string) => ({ product_id, variant_id: null, name: product_id, price: 1000, quantity: 1 }) as CartItem;
const saved = () => JSON.parse(localStorage.getItem("scheniders-cart") ?? "null").state.items.map((i: CartItem) => i.product_id);

beforeEach(() => {
  vi.resetModules();
  localStorage.setItem("scheniders-cart", JSON.stringify({ state: { items: [line("first")] }, version: 0 }));
});

afterEach(() => vi.restoreAllMocks());

const save = (...ids: string[]) => localStorage.setItem("scheniders-cart", JSON.stringify({ state: { items: ids.map(line) }, version: 0 }));

it("keeps what another tab added since this one opened", async () => {
  const { useCart } = await import("./cart-store");
  await useCart.persist.rehydrate();
  save("first", "other tab");
  useCart.getState().addItem(line("second"));
  expect(saved()).toEqual(["first", "other tab", "second"]);
});

it("shows what another tab does to the cart, and only to this store's", async () => {
  const { useCart, followOtherTabs } = await import("./cart-store");
  await useCart.persist.rehydrate();
  const stop = followOtherTabs();
  const shown = () => useCart.getState().items.map((i) => i.product_id);
  save("first", "other tab");
  window.dispatchEvent(new StorageEvent("storage", { key: "scheniders-cart:another-store" }));
  expect(shown()).toEqual(["first"]);
  window.dispatchEvent(new StorageEvent("storage", { key: "scheniders-cart" }));
  expect(shown()).toEqual(["first", "other tab"]);
  stop();
  save("first");
  window.dispatchEvent(new StorageEvent("storage", { key: "scheniders-cart" }));
  expect(shown()).toEqual(["first", "other tab"]);
});

it.each([
  ["full", ["setItem"]],
  ["closed to the store", ["getItem", "setItem", "removeItem"]],
] as const)("goes on in memory when the phone's storage is %s", async (_label, refused) => {
  const { useCart } = await import("./cart-store");
  await useCart.persist.rehydrate();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const call of refused) {
    vi.spyOn(Storage.prototype, call).mockImplementation(() => {
      throw new DOMException("no", "QuotaExceededError");
    });
  }
  const ids = () => useCart.getState().items.map((i) => i.product_id);
  useCart.getState().addItem(line("second"));
  useCart.getState().addItem(line("third"));
  expect(ids()).toEqual(["first", "second", "third"]);
  // After the order is placed: the page moves on.
  useCart.getState().clearCart();
  expect(ids()).toEqual([]);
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
