import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import type { CartItem } from "@scheniders/shared";
import { lookShopPageShown, pageShownIn } from "@scheniders/shared/look-shop";
import { useCart } from "@/lib/cart-store";

const pathname = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

import { LookShopBar } from "./look-shop-bar";
import { TriedShopBar } from "./tried-shop-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LINE: CartItem = { product_id: "p1", variant_id: null, name: "موبايل", variant_name: null, price: 45_000, base_price: 45_000, quantity: 1, image_url: null };
const mounted: Array<() => void> = [];

const PREVIEW = <LookShopBar lookName="فولت" chooseHref="https://app.example/store/looks?look=t2_volt" framed={false} sampleCart={[LINE]} />;

async function open(path = "/", line: React.ReactElement = PREVIEW, framed = false): Promise<HTMLElement> {
  pathname.current = path;
  vi.stubGlobal("top", framed ? {} : window.self);
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => {
    root.render(
      <>
        {line}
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the line over a preview shop", () => {
  it("names the look and leads back to choose it", async () => {
    const el = await open();
    expect(el.textContent).toContain("شكل فولت");
    expect(follows(el, "[data-look-strip] a")).toBe(true);
  });

  it("shows no line inside the merchant app's own frame, which says it already", async () => {
    const el = await open("/", <LookShopBar lookName="فولت" chooseHref="https://app.example/" framed sampleCart={[]} />, true);
    expect(el.querySelector("[data-look-strip]")).toBeNull();
  });

  it("tells the merchant app around it which page shows, and nobody else", async () => {
    const said = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    const framedBy = vi.spyOn(document, "referrer", "get").mockReturnValue("https://app.usefermi.com/store/looks");
    await open("/products/volt-phone", PREVIEW, true);
    expect(said.mock.calls).toEqual([[lookShopPageShown("/products/volt-phone"), "https://app.usefermi.com"]]);

    said.mockClear();
    framedBy.mockReturnValue("https://another.example/");
    await open("/", PREVIEW, true);
    framedBy.mockReturnValue("https://app.usefermi.com/");
    await open("/", PREVIEW, false);
    expect(said).not.toHaveBeenCalled();
  });

  it("lets the visitor walk the shop and holds back links that leave it", async () => {
    const el = await open();
    expect(follows(el, "#inside")).toBe(true);
    expect(el.querySelector("[role=status]")).toBeNull();
    expect(follows(el, "#whatsapp")).toBe(false);
    expect(el.querySelector("[role=status]")?.textContent).toContain("متجر للعرض");
  });
});

it("the merchant app reads a page only from such a message", () => {
  expect(pageShownIn(lookShopPageShown("/checkout"))).toBe("/checkout");
  for (const other of [null, "look_shop_page", { type: "resize", path: "/" }, { type: "look_shop_page" }, { type: "look_shop_page", path: 3 }]) {
    expect(pageShownIn(other)).toBeNull();
  }
});

describe("the line over a merchant's own shop in a look", () => {
  const OWN = <TriedShopBar lookName="فجر" chooseHref="https://app.example/store/looks?look=t3_dawn" framed={false} sampleCart={[LINE]} />;

  it("says whose shop it is, that nobody else sees it, and leads back to choose the look", async () => {
    const el = await open("/", OWN);
    expect(el.textContent).toContain("هذا متجرك بشكل فجر، بس إنت تشوفه");
    expect(el.querySelector("[data-look-strip] a")?.getAttribute("href")).toBe("https://app.example/store/looks?look=t3_dawn");
  });

  it("holds nothing back: the links are the merchant's own", async () => {
    const el = await open("/", OWN);
    expect(follows(el, "#whatsapp")).toBe(true);
  });

  it("has something in the cart when the merchant jumps there", async () => {
    await open("/cart", OWN);
    expect(useCart.getState().items.map((i) => i.product_id)).toEqual(["p1"]);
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
