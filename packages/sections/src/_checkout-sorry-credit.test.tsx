// @vitest-environment jsdom
// The shop's sorry credit in the cart checkout: a browser that opened the
// shop's link sees it come off once the number is the right one. Any other
// browser sends no request (its credit still comes off on the server).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { creditCookieValue } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { useCart } from "./helpers/cart-store";
import checkout_form from "./checkout_form";
import checkout_order_summary from "./checkout_order_summary";

const TENANT = "44444444-4444-4444-8444-444444444444";
const ctx = {
  tenant: {
    id: TENANT,
    business_name: "متجر",
    store_config: { contact: { whatsapp_number: "07701234567" } },
    store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } } } },
  } as never,
  runtime: {
    page_id: "checkout" as const,
    breakpoint: "mobile" as const,
    locale: "ar" as const,
    audience_segments: [],
    ab_test_arms: {},
    now: new Date("2026-12-24T00:00:00Z"),
  },
  products: [],
  categories: [],
};

const checkout = () =>
  React.createElement(
    StoreBaseProvider,
    { base: "", children: null },
    React.createElement(checkout_form.render, { props: checkout_form.defaultProps, ctx }),
    React.createElement(checkout_order_summary.render, { props: checkout_order_summary.defaultProps, ctx }),
  );

const creditCalls = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url) === "/api/credit");
const line = () => document.querySelector("p[data-sorry-credit]");

async function settle() {
  await act(async () => {
    vi.advanceTimersByTime(700);
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

function typePhone(value: string) {
  const input = document.querySelector<HTMLInputElement>("input[type=tel]");
  if (!input) throw new Error("no phone field");
  fireEvent.change(input, { target: { value } });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  useCart.setState({ items: [] });
  useCart.getState().addItem({
    product_id: "11111111-1111-4111-8111-111111111111",
    variant_id: null,
    name: "عطر",
    variant_name: null,
    price: 25000,
    quantity: 1,
    image_url: null,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== "/api/credit") return Response.json({});
      const { phone } = JSON.parse(String(init?.body)) as { phone?: string };
      return Response.json({ left: 5000, samePhone: phone === "07701234567" });
    }),
  );
});

afterEach(() => {
  cleanup();
  document.cookie = "sb_credit=; max-age=0; path=/";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("sorry credit in the checkout", () => {
  it("asks for the right number first, then takes it off the form and the summary", async () => {
    document.cookie = `sb_credit=${creditCookieValue(TENANT, "0123456789abcdef0123")}; path=/`;
    render(checkout());
    await settle();
    expect(line()?.getAttribute("data-sorry-credit")).toBe("waiting");
    expect(document.querySelector("div[data-sorry-credit]")).toBeNull();

    typePhone("0770 123 4567");
    await settle();
    expect(line()?.getAttribute("data-sorry-credit")).toBe("applies");
    expect(line()?.textContent).toContain("5,000");
    expect(document.querySelector("div[data-sorry-credit]")?.textContent).toContain("−5,000");
    // 25,000 + 5,000 delivery - 5,000 credit.
    expect(document.body.textContent).toContain("25,000");
    expect(document.body.textContent).not.toContain("30,000");

    typePhone("0770 999 9999");
    await settle();
    expect(line()?.getAttribute("data-sorry-credit")).toBe("waiting");
    expect(document.body.textContent).toContain("30,000");
  });

  it("sends nothing and shows nothing without the link", async () => {
    render(checkout());
    typePhone("0770 123 4567");
    await settle();
    expect(creditCalls()).toHaveLength(0);
    expect(line()).toBeNull();
  });

  it("stays in the summary when the cart changes after it, like the governorate picked next", async () => {
    document.cookie = `sb_credit=${creditCookieValue(TENANT, "0123456789abcdef0123")}; path=/`;
    render(checkout());
    typePhone("0770 123 4567");
    await settle();
    act(() => useCart.getState().setGovernorate("BG"));
    await settle();
    expect(document.querySelector("div[data-sorry-credit]")?.textContent).toContain("−5,000");
    expect(document.body.textContent).not.toContain("30,000");
  });
});
