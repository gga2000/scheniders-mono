// @vitest-environment jsdom
// The deal on the thank-you page end to end: the cover comes down as the deal
// goes up (or when none comes), a yes shows the new total and marks the
// receipt's stash, and a reload after it opens on the receipt.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import post_purchase_offer from "../post_purchase_offer";
import { DEAL_COVER_ATTR, ORDER_UPDATED_EVENT } from "../helpers/deal-cover";
import { pageCtx } from "../_cart-checkout-fixtures";
import { mountInStore } from "../_cart-checkout-test-utils";

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span data-img={alt} />,
}));

/** A cold run on a busy CI machine loads the overlay's modules slowly. */
const SLOW = 5000;

const ORDER = "70ff6029-0000-4000-8000-000000000000";
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);

const deal = {
  kind: "deal",
  product_id: "envoy",
  name: "انفوي",
  image_url: null,
  base_price: 24000,
  offer_price: 19000,
  compare_at_price: 42000,
  discount_percentage: 21,
  headline: null,
  description: null,
  expires_at: new Date(NOW + 9 * 60_000).toISOString(),
  attributes: [],
  total_if_added: 55750,
};

function stash(over: Record<string, unknown> = {}) {
  window.sessionStorage.setItem(
    "schn:last-order",
    JSON.stringify({
      number: "4261206067",
      order_id: ORDER,
      upsell_token: "proof",
      items: [{ name: "فيوجن", variant: null, qty: 1, price: 36750 }],
      delivery_fee: 0,
      total: 36750,
      deal_pending: true,
      ts: NOW - 2000,
      ...over,
    }),
  );
}

const readStash = () => JSON.parse(window.sessionStorage.getItem("schn:last-order") ?? "{}") as Record<string, unknown>;
const covered = () => document.documentElement.hasAttribute(DEAL_COVER_ATTR);

function json(body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
}

function mount() {
  const Offer = post_purchase_offer.render;
  return mountInStore(
    <Offer props={post_purchase_offer.defaultProps} ctx={pageCtx("checkout_success", "ar", undefined, "4261206067")} />,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  window.sessionStorage.clear();
  document.documentElement.setAttribute(DEAL_COVER_ATTR, "");
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute(DEAL_COVER_ATTR);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("post-purchase deal on the thank-you page", () => {
  it("lifts the cover once the deal is up, and after a yes shows the new total and updates the receipt", async () => {
    stash();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? json({ success: true, offer_price: 19000, total: 55750, delivery_fee: 0 })
        : json({ offers: [deal], order_total: 36750, server_now: NOW }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const updated = vi.fn();
    window.addEventListener(ORDER_UPDATED_EVENT, updated);
    mount();

    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    expect(covered()).toBe(false);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "ضيف انفوي لطلبي بـ 19,000" }));
    });
    await waitFor(() => expect(document.body.textContent).toContain("انضاف لطلبك"), { timeout: SLOW });
    expect(document.body.textContent).toContain("55,750");
    expect(updated).toHaveBeenCalled();
    const after = readStash();
    expect(after.total).toBe(55750);
    expect(after.deal_pending).toBe(false);
    expect(after.items).toEqual([
      { name: "فيوجن", variant: null, qty: 1, price: 36750 },
      { name: "انفوي", variant: null, qty: 1, price: 19000, is_new: true },
    ]);

    fireEvent.click(screen.getByRole("button", { name: "تمام، شوف طلبي" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.scrollTo).toHaveBeenCalled();
    window.removeEventListener(ORDER_UPDATED_EVENT, updated);
  });

  it("lifts the cover and settles the flag when no deal comes, so a reload opens on the receipt", async () => {
    stash();
    vi.stubGlobal("fetch", vi.fn(() => json({ offers: [], order_total: 36750, server_now: NOW })));
    mount();
    await waitFor(() => expect(covered()).toBe(false), { timeout: SLOW });
    await waitFor(() => expect(readStash().deal_pending).toBe(false), { timeout: SLOW });
    expect(readStash().deal_pending).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("lifts the cover when this browser holds no proof for the order", () => {
    vi.stubGlobal("fetch", vi.fn());
    mount();
    expect(covered()).toBe(false);
  });
});
