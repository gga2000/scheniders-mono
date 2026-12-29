// @vitest-environment jsdom
// =====================================================================
// One order button at a time on the cart page (sticky_cta_bar, hide_with)
// =====================================================================
// The summary and the bar at the bottom of a phone's screen lead to the same
// checkout. With `hide_with: "page_button"` the bar waits until the summary's
// own button has left the screen; without it nothing changes.
// =====================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import type { CartItem } from "@scheniders/shared";
import cart_summary, { type Props as SummaryProps } from "./cart_summary";
import sticky_cta_bar, { type Props as BarProps } from "./sticky_cta_bar";
import { useCart } from "./helpers/cart-store";
import { StoreBaseProvider } from "./helpers/store-context";
import { IRAQ_DRAFT_TENANT, productCtx } from "./_pdp-fixtures";

const LINE: CartItem = { product_id: "p1", variant_id: null, variant_name: null, name: "دريل", price: 25_000, quantity: 1, image_url: null };

/** The page's button comes on screen, or leaves it. */
let report: ((onScreen: boolean) => void) | null = null;
const watched: Element[] = [];

function open({ bar = {}, summary = {}, withSummary = true }: { bar?: Partial<BarProps>; summary?: Partial<SummaryProps>; withSummary?: boolean } = {}) {
  const ctx = productCtx(undefined, { tenant: IRAQ_DRAFT_TENANT });
  const Summary = cart_summary.render;
  const Bar = sticky_cta_bar.render;
  const { container } = render(
    <StoreBaseProvider base="">
      {withSummary && <Summary props={{ ...cart_summary.defaultProps, ...summary }} ctx={ctx} />}
      <Bar props={{ ...sticky_cta_bar.defaultProps, hide_with: "page_button", ...bar }} ctx={ctx} />
    </StoreBaseProvider>,
  );
  return () => container.querySelector('[role="region"][data-bottom-bar]')?.hasAttribute("inert") === false;
}
/** Reads the shopper's saved cart in, as the page does after it has mounted. */
const readCart = (items: CartItem[]) =>
  act(async () => {
    await useCart.persist.rehydrate();
    useCart.setState({ items });
  });

beforeEach(() => {
  report = null;
  watched.length = 0;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(seen: (entries: { isIntersecting: boolean }[]) => void) {
        report = (onScreen) => act(() => seen([{ isIntersecting: onScreen }]));
      }
      observe(el: Element) {
        watched.push(el);
      }
      disconnect() {
        report = null;
      }
    },
  );
});
afterEach(() => {
  cleanup();
  act(() => useCart.setState({ items: [] }));
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("the cart's bar beside the summary's own order button", () => {
  it.each(["chunky", "soft"] as const)("steps aside while that button is on screen, in the %s summary", async (style) => {
    useCart.setState({ items: [LINE] });
    const barShows = open({ summary: { style: style === "soft" ? "soft" : undefined } });
    // Not for a moment on the first paint either, before the cart is read in.
    expect(barShows()).toBe(false);
    await readCart([LINE]);
    expect(watched.at(-1)?.getAttribute("href")).toBe("/checkout");
    report?.(true);
    expect(barShows()).toBe(false);
    report?.(false);
    expect(barShows()).toBe(true);
    report?.(true);
    expect(barShows()).toBe(false);
  });

  it("shows in a cart page without the summary, and in an empty cart", async () => {
    const alone = open({ withSummary: false });
    await readCart([LINE]);
    expect(alone()).toBe(true);
    cleanup();
    const empty = open();
    await readCart([]);
    expect(empty()).toBe(true);
  });

  it("stays as it was unless the page asks for it", async () => {
    const barShows = open({ bar: { hide_with: undefined } });
    expect(barShows()).toBe(true);
    await readCart([LINE]);
    expect(barShows()).toBe(true);
    expect(watched).toEqual([]);
  });
});
