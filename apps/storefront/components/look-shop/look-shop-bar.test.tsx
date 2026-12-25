import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import type { CartItem } from "@scheniders/shared";
import { useCart } from "@/lib/cart-store";

const pathname = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

import { LookShopBar } from "./look-shop-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LINE: CartItem = { product_id: "p1", variant_id: null, name: "موبايل", variant_name: null, price: 45_000, base_price: 45_000, quantity: 1, image_url: null };
const mounted: Array<() => void> = [];

async function open(path = "/"): Promise<HTMLElement> {
  pathname.current = path;
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => {
    root.render(
      <>
        <LookShopBar lookName="فولت" chooseHref="https://app.example/store/looks?look=t2_volt" framed={false} sampleCart={[LINE]} />
        <main>
          <a id="inside" href="/products">المنتجات</a>
          <a id="whatsapp" href="https://wa.me/9647700000000">واتساب</a>
        </main>
      </>,
    );
  });
  mounted.push(() => {
    act(() => root.unmount());
    el.remove();
  });
  return el;
}

/** Taps a link and says whether the browser would have followed it. */
function follows(el: HTMLElement, selector: string): boolean {
  const link = el.querySelector(selector);
  if (!link) throw new Error(`no ${selector}`);
  let followed = false;
  const after = (e: Event) => {
    followed = !e.defaultPrevented;
    e.preventDefault(); // jsdom has nowhere to go
  };
  window.addEventListener("click", after);
  act(() => {
    link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  window.removeEventListener("click", after);
  return followed;
}

beforeEach(() => {
  useCart.setState({ items: [] });
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  while (mounted.length) mounted.pop()?.();
});

describe("the line over a preview shop", () => {
  it("names the look and leads back to choose it", async () => {
    const el = await open();
    expect(el.textContent).toContain("شكل فولت");
    expect(follows(el, "[data-look-shop-bar] a")).toBe(true);
  });

  it("lets the visitor walk the shop and holds back links that leave it", async () => {
    const el = await open();
    expect(follows(el, "#inside")).toBe(true);
    expect(el.querySelector("[role=status]")).toBeNull();
    expect(follows(el, "#whatsapp")).toBe(false);
    expect(el.querySelector("[role=status]")?.textContent).toContain("متجر للعرض");
  });
});

describe("the cart of a preview shop", () => {
  it("has something in it for a visitor who jumps straight there, once", async () => {
    await open("/cart");
    expect(useCart.getState().items.map((i) => i.product_id)).toEqual(["p1"]);
    useCart.setState({ items: [] });
    await open("/checkout");
    expect(useCart.getState().items).toEqual([]);
  });

  it("is left alone on every other page, and when the visitor filled it", async () => {
    await open("/products");
    expect(useCart.getState().items).toEqual([]);
    useCart.setState({ items: [{ ...LINE, product_id: "mine" }] });
    await open("/cart");
    expect(useCart.getState().items.map((i) => i.product_id)).toEqual(["mine"]);
  });
});
