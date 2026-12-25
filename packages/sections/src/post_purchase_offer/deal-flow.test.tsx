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
    await waitFor(() => expect(covered()).toBe(false), { timeout: SLOW });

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
      { name: "انفوي", variant: null, image: null, qty: 1, price: 19000, is_new: true },
    ]);

    fireEvent.click(screen.getByRole("button", { name: "تمام، شوف طلبي" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.scrollTo).toHaveBeenCalled();
    window.removeEventListener(ORDER_UPDATED_EVENT, updated);
  });

  it("keeps the deal up after a passing failure, so the same tap can add it", async () => {
    stash();
    let posts = 0;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method !== "POST") return json({ offers: [deal], order_total: 36750, server_now: NOW });
      posts += 1;
      return posts === 1
        ? Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 503 }))
        : json({ success: true, offer_price: 19000, total: 55750, delivery_fee: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    const yes = () => screen.getByRole("button", { name: "ضيف انفوي لطلبي بـ 19,000" });

    await act(async () => {
      fireEvent.click(yes());
    });
    // Still on the deal, saying the order is unchanged; nothing in the receipt.
    expect((await screen.findByRole("alert", undefined, { timeout: SLOW })).textContent).toContain("طلبك مثل ما هو");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(readStash().items).toHaveLength(1);

    await act(async () => {
      fireEvent.click(yes());
    });
    await waitFor(() => expect(document.body.textContent).toContain("انضاف لطلبك"), { timeout: SLOW });
    expect(readStash().total).toBe(55750);
  });

  it("says the deal ended when the server says it is gone, and leaves the receipt as it was", async () => {
    stash();
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 409 }))
          : json({ offers: [deal], order_total: 36750, server_now: NOW }),
      ),
    );
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    const yes = screen.getByRole("button", { name: "ضيف انفوي لطلبي بـ 19,000" });
    await act(async () => {
      fireEvent.click(yes);
    });
    expect((await screen.findByRole("alert", undefined, { timeout: SLOW })).textContent).toBe("العرض خلص. طلبك مثل ما هو.");
    expect((yes as HTMLButtonElement).disabled).toBe(true);
    expect(readStash()).toMatchObject({ total: 36750 });
    expect(readStash().items).toHaveLength(1);
    // One no leaves; there is no last chance for a deal that has ended.
    fireEvent.click(screen.getAllByRole("button", { name: /^لا شكراً/ })[0]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks again after a passing failure while the page loads, and shows the deal", async () => {
    stash();
    let gets = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        gets += 1;
        return gets === 1
          ? Promise.resolve(new Response("{}", { status: 503 }))
          : json({ offers: [deal], order_total: 36750, server_now: NOW });
      }),
    );
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    expect(gets).toBe(2);
  });

  it("tells the store to confirm now when the deal it holds for could not be loaded", async () => {
    stash();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      init?.method === "POST" ? json({ success: true }) : Promise.reject(new TypeError("offline")),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mount();
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true), {
      timeout: SLOW,
    });
    const gets = fetchMock.mock.calls.filter(([, init]) => init?.method !== "POST");
    expect(gets).toHaveLength(3);
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ declined: true });
    await waitFor(() => expect(covered()).toBe(false), { timeout: SLOW });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not list the add-on twice when the server already had it", async () => {
    stash();
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? json({ success: true, already_added: true, total: 55750, delivery_fee: 0 })
          : json({ offers: [deal], order_total: 36750, server_now: NOW }),
      ),
    );
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "ضيف انفوي لطلبي بـ 19,000" }));
    });
    await waitFor(() => expect(document.body.textContent).toContain("انضاف لطلبك"), { timeout: SLOW });
    expect(readStash().items).toHaveLength(1);
    expect(readStash().total).toBe(55750);
  });

  const lastChance = {
    product_id: "envoy",
    name: "انفوي",
    image_url: "/p/envoy.webp",
    base_price: 24000,
    offer_price: 17000,
    compare_at_price: 42000,
    total_if_added: 53750,
  };

  it("after the first no records it, then shows the last chance at its own price", async () => {
    stash();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method !== "POST") return json({ offers: [{ ...deal, last_chance: lastChance }], order_total: 36750, server_now: NOW });
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      if (body.step === "main") return json({ success: true, last_chance: true });
      return json({ success: true, offer_price: 17000, total: 53750, delivery_fee: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: /^لا شكراً/ })[0]);
    });
    await screen.findByRole("button", { name: "إي، ضيفه قبل لا يطير" }, { timeout: SLOW });
    expect(document.body.textContent).toContain("17,000");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "إي، ضيفه قبل لا يطير" }));
    });
    await waitFor(() => expect(document.body.textContent).toContain("انضاف لطلبك"), { timeout: SLOW });
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)));
    expect(posts).toEqual([
      { declined: true, step: "main" },
      { product_id: "envoy", placement: "last_chance" },
    ]);
    expect(readStash().items).toContainEqual({ name: "انفوي", variant: null, image: "/p/envoy.webp", qty: 1, price: 17000, is_new: true });
  });

  it("tells the store after the final no, so the order is confirmed without waiting", async () => {
    stash();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? json(JSON.parse(String(init.body)).step === "main" ? { success: true, last_chance: true } : { success: true })
        : json({ offers: [{ ...deal, last_chance: lastChance }], order_total: 36750, server_now: NOW }),
    );
    vi.stubGlobal("fetch", fetchMock);
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: /^لا شكراً/ })[0]);
    });
    fireEvent.click(await screen.findByRole("button", { name: "لا شكراً، روح لطلبي" }, { timeout: SLOW }));
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(posts.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([{ declined: true, step: "main" }, { declined: true }]);
    expect((posts[1][1]?.headers as Record<string, string>)["x-upsell-proof"]).toBe("proof");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("without a last chance, one no ends it and tells the store", async () => {
    stash();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      init?.method === "POST" ? json({ success: true }) : json({ offers: [deal], order_total: 36750, server_now: NOW }),
    );
    vi.stubGlobal("fetch", fetchMock);
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: /^لا شكراً/ })[0]);
    });
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(posts.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([{ declined: true }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([
    ["card", "post-purchase-deal-card"],
    ["story", "post-purchase-deal"],
  ])("draws the %s look the merchant picked", async (look, layer) => {
    stash();
    vi.stubGlobal("fetch", vi.fn(() => json({ offers: [{ ...deal, look }], order_total: 36750, server_now: NOW })));
    mount();
    const dialog = await screen.findByRole("dialog", undefined, { timeout: SLOW });
    expect(dialog.getAttribute("data-layer")).toBe(layer);
  });

  it("uses the merchant's own words for the offer", async () => {
    stash();
    const copy = { headline_i18n: { ar: "عطرك الثاني بنص السعر" } };
    vi.stubGlobal("fetch", vi.fn(() => json({ offers: [{ ...deal, copy }], order_total: 36750, server_now: NOW })));
    mount();
    await screen.findByRole("dialog", undefined, { timeout: SLOW });
    expect(screen.getByRole("heading", { name: "عطرك الثاني بنص السعر" })).toBeTruthy();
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

  it("says an order bump has ended when the server refuses it, and lets the shopper close it", async () => {
    stash({ deal_pending: false });
    const bump = { ...deal, kind: "bump", product_id: "wayfer", name: "وايفر", expires_at: null, discount_percentage: 20 };
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 404 }))
          : json({ offers: [bump, { ...bump, product_id: "other", name: "ثاني" }], order_total: 36750, server_now: NOW }),
      ),
    );
    mount();
    const card = await screen.findByText("وايفر", undefined, { timeout: SLOW });
    const section = card.closest("[data-layer='post-purchase-offer']") as HTMLElement;
    const [add, no] = Array.from(section.querySelectorAll("button"));
    await act(async () => {
      fireEvent.click(add);
    });
    expect((await screen.findByRole("alert", undefined, { timeout: SLOW })).textContent).toBe("العرض خلص. طلبك مثل ما هو.");
    expect(add.disabled).toBe(true);
    // An ended offer does not lead to the next one: no closes the card.
    fireEvent.click(no);
    expect(screen.queryByText("ثاني")).toBeNull();
    expect(document.querySelector("[data-layer='post-purchase-offer']")).toBeNull();
  });

  it("lifts the cover when this browser holds no proof for the order", () => {
    vi.stubGlobal("fetch", vi.fn());
    mount();
    expect(covered()).toBe(false);
  });
});
