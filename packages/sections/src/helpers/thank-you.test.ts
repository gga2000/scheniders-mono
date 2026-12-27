// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { goToThankYou } from "./thank-you";

const receipt = { items: [{ name: "انفوي بلو", variant: null, qty: 1, price: 29_750 }], subtotal: 29_750, delivery_fee: 5000, total: 34_750 };
const go = (...args: Parameters<typeof goToThankYou>) => {
  const location = { href: "" };
  vi.stubGlobal("location", location);
  goToThankYou(...args);
  return location.href;
};

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("goToThankYou", () => {
  it("lists the order as the server recorded it, with nobody's name", () => {
    expect(go("/s/shop", { orderNumber: "42 61", orderId: "o1", total: 33_000, deliveryFee: 3000 }, receipt)).toBe("/s/shop/checkout/success?order=42%2061");
    const kept = JSON.parse(sessionStorage.getItem("schn:last-order") ?? "{}");
    expect(kept).toMatchObject({ number: "42 61", order_id: "o1", items: receipt.items, delivery_fee: 3000, total: 33_000, deal_pending: false });
    expect(kept).not.toHaveProperty("customer_name");
  });
  it("goes there without a number, and without a receipt the browser refuses to keep", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("private browsing");
    });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(go("", {}, receipt)).toBe("/checkout/success");
  });
});
