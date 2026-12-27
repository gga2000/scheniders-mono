// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useCart } from "./cart-store";
import { earlyFormScript } from "./early-form";
import { cartKeyFor } from "./phone-storage";
import { useEarlyTap } from "./use-early-tap";

const LINE = { variant_id: null, variant_name: null, price: 1000, quantity: 1, image_url: null };

function Add() {
  const addItem = useCart((s) => s.addItem);
  const add = () => addItem({ ...LINE, product_id: "new", name: "new" });
  const earlyTap = useEarlyTap(add);
  return (
    <button type="button" onClick={add} {...earlyTap}>
      <span>add</span>
    </button>
  );
}

const button = () => document.querySelector("button");
const tap = () => document.querySelector("span")?.click();
const cart = () => useCart.getState().items.map((item) => [item.product_id, item.quantity]);

let host: HTMLDivElement;
let root: Root | undefined;
/** Scripts arrive: React hydrates, then the layout reads the saved cart back. */
async function wake() {
  await act(async () => {
    root = hydrateRoot(host, <Add />);
  });
  await act(async () => {
    await useCart.persist.rehydrate();
  });
}

beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});
beforeEach(() => {
  // A new page: exactly what the head runs, with nothing else in scope.
  new Function(earlyFormScript())();
  localStorage.clear();
  useCart.setState({ items: [] });
  document.body.innerHTML = "";
  host = document.body.appendChild(document.createElement("div"));
  host.innerHTML = renderToString(<Add />);
});
afterEach(async () => {
  await act(async () => root?.unmount());
});

describe("add to cart tapped before the page's scripts run", () => {
  it("adds once, next to what the saved cart already held", async () => {
    const saved = { state: { items: [{ ...LINE, product_id: "old", name: "old" }] }, version: useCart.persist.getOptions().version };
    localStorage.setItem(cartKeyFor(useCart.persist.getOptions().name ?? "", location.pathname), JSON.stringify(saved));
    tap();
    tap();
    expect(button()?.hasAttribute("data-early-tapped")).toBe(true);
    await wake();
    expect(cart()).toEqual([["old", 1], ["new", 1]]);
    expect(button()?.hasAttribute("data-early-tapped")).toBe(false);
  });

  it("adds once when the tap itself wakes the button and React handles it", async () => {
    await act(async () => {
      root = hydrateRoot(host, <Add />);
      tap();
    });
    await act(async () => {
      await useCart.persist.rehydrate();
    });
    expect(cart()).toEqual([["new", 1]]);
    expect(button()?.hasAttribute("data-early-tapped")).toBe(false);
  });

  it("adds nothing without a tap, and a later tap adds one", async () => {
    await wake();
    expect(cart()).toEqual([]);
    await act(async () => tap());
    expect(cart()).toEqual([["new", 1]]);
    expect(button()?.hasAttribute("data-early-tapped")).toBe(false);
  });
});
