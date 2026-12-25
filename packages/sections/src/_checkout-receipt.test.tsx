// @vitest-environment jsdom
// The order form and the receipt beside it are two sections of one page:
// they name one total, whatever the form alone knows (points, a friend's
// code, a total the server raised), and both keep showing the order while
// the thank-you page opens.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { creditCookieValue, type CartItem } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { useCart } from "./helpers/cart-store";
import checkout_form from "./checkout_form";
import checkout_order_summary from "./checkout_order_summary";
import { fixtureTenant, productRuntime } from "./_pdp-fixtures";

const LINE: CartItem = {
  product_id: "22222222-2222-4222-8222-222222222222",
  variant_id: null,
  name: "عطر تجريبي",
  variant_name: null,
  price: 25_000,
  quantity: 2,
  image_url: null,
};
const tenant = (fee_iqd: number) => ({
  ...fixtureTenant,
  store_config_v2: {
    commerce: {
      shipping: { default_rate: { fee_iqd } },
      loyalty: { enabled: true, earn_per_iqd: 0.001, redeem_value_iqd: 100 },
      referral: { enabled: true, friend_discount_pct: 10 },
    },
  },
});

let orders: Record<string, unknown>[];
/** What the order route answers, by attempt. */
let answers: { status: number; body: unknown }[];

function Page({ style, fee }: { style?: "soft"; fee: number }) {
  const Form = checkout_form.render;
  const Summary = checkout_order_summary.render;
  const ctx = {
    tenant: tenant(fee) as never,
    runtime: { ...productRuntime, locale: "ar" as const, page_id: "checkout" as const },
    products: [],
    categories: [],
  };
  return (
    <StoreBaseProvider base="/s/fixture-store">
      <Form props={{ ...checkout_form.defaultProps, style }} ctx={ctx} />
      <Summary props={{ ...checkout_order_summary.defaultProps, style }} ctx={ctx} />
    </StoreBaseProvider>
  );
}

const $ = <T extends HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`missing ${selector}`);
  return el;
};
const set = (selector: string, value: string) => fireEvent.change($(selector), { target: { value } });
const bar = () => $("[data-order-bar]");
const receipt = () => $("dl").textContent ?? "";
const send = () =>
  act(async () => {
    fireEvent.submit($("form"));
  });
const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function open({ style, fee = 5_000 }: { style?: "soft"; fee?: number } = {}) {
  render(<Page style={style} fee={fee} />);
  set('input[name="name"]', "زينب");
  set('input[name="phone"]', "07802301677");
  set('select[name="governorate"]', "BG");
  set('input[name="city"]', "الكرادة");
  set('textarea[name="address"]', "قرب الجسر");
  await wait(700);
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  window.localStorage.clear();
  window.sessionStorage.clear();
  useCart.setState({ items: [LINE], coupon: null, couponCode: null, governorate: null });
  orders = [];
  answers = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (url.includes("/api/loyalty/balance")) return json({ balance: 40 });
      if (url.includes("/api/referral/validate")) return json({ valid: true, friend_discount_pct: 10 });
      if (url === "/api/credit") return json({ left: 3_000, samePhone: true });
      if (url !== "/api/checkout/orders" || init?.method !== "POST") return json({});
      orders.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      const answer = answers.shift() ?? { status: 200, body: { success: true, order_number: "4261225001", total: 55_000 } };
      return json(answer.body, answer.status);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  useCart.setState({ items: [], coupon: null, couponCode: null, governorate: null });
  document.cookie = "sb_credit=; max-age=0; path=/";
});

describe("one total on the checkout page", () => {
  it("counts the points in the receipt, as the order button does", async () => {
    await open();
    expect(bar().textContent).toContain("55,000");
    expect(receipt()).toContain("المجموع55,000");
    set('input[name="loyalty_order_number"]', "4260910007");
    await wait(700);
    fireEvent.click([...document.querySelectorAll("button")].find((b) => b.textContent === "استعمل الكل") as HTMLElement);
    // 40 points at 100 IQD.
    expect(bar().textContent).toContain("51,000");
    expect(receipt()).toContain("خصم نقاطك−4,000");
    expect(receipt()).toContain("المجموع51,000");
  });

  it("counts a friend's code in the receipt", async () => {
    await open({ style: "soft" });
    set('input[name="referral_code"]', "AB3K7M");
    await wait(700);
    expect(bar().textContent).toContain("50,000");
    expect($('[data-receipt-line="referral"]').textContent).toContain("خصم رمز صديقك−5,000");
    expect($("[data-checkout-style=soft] dl, [data-receipt-line=delivery]").closest("section")?.textContent).toContain("المجموع50,000");
  });

  it("counts the shop's credit beside a friend's code, and still does once the order is in", async () => {
    document.cookie = `sb_credit=${creditCookieValue(fixtureTenant.id, "0123456789abcdef0123")}; path=/`;
    await open();
    set('input[name="referral_code"]', "AB3K7M");
    await wait(700);
    const shown = () => {
      // 50,000, a tenth off, 5,000 delivery, 3,000 credit.
      expect(bar().textContent).toContain("47,000");
      expect(receipt()).toContain("خصم رمز صديقك−5,000");
      expect(receipt()).toContain("رصيدك من المتجر−3,000");
      expect(receipt()).toContain("المجموع47,000");
    };
    shown();
    await send();
    await waitFor(() => expect(useCart.getState().items).toEqual([]));
    shown();
  });

  it("takes the server's total and fee once the shopper was told them", async () => {
    answers = [{ status: 409, body: { success: false, totalChanged: { total: 58_000, deliveryFee: 8_000, couponEnded: false } } }];
    await open();
    await send();
    await waitFor(() => expect(bar().textContent).toContain("58,000"));
    expect(receipt()).toContain("التوصيل8,000");
    expect(receipt()).toContain("المجموع58,000");
  });

  it("says delivery is in the total when the server charges for it, though the page thought it free", async () => {
    answers = [{ status: 409, body: { success: false, totalChanged: { total: 55_000, deliveryFee: 5_000, couponEnded: false } } }];
    await open({ fee: 0 });
    expect(bar().textContent).toContain("التوصيل مجاني");
    await send();
    await waitFor(() => expect(bar().textContent).toContain("ويا التوصيل"));
  });
});

describe("an order just placed", () => {
  it("stays on the page, busy, until the thank-you page opens, and is sent once", async () => {
    await open();
    await send();
    await waitFor(() => expect(useCart.getState().items).toEqual([]));
    expect(bar().textContent).toContain("55,000");
    expect(bar().textContent).toContain("طلبك وصلنا!");
    expect(receipt()).toContain("المجموع55,000");
    expect(document.body.textContent).toContain("عطر تجريبي");
    await send();
    expect(orders).toHaveLength(1);
  });

  it("is over when the shopper comes back from the thank-you page", async () => {
    await open();
    await send();
    await waitFor(() => expect(useCart.getState().items).toEqual([]));
    await act(async () => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });
    expect(document.querySelector("[data-order-bar]")).toBeNull();
    // As a fresh visit with an empty cart: the way to the products, not a button that can never work.
    expect(document.querySelector("[data-cart-empty]")).not.toBeNull();
  });
});

describe("a field that still needs the shopper", () => {
  it("is brought to the middle of the screen, clear of the bar", async () => {
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
    const focused = vi.spyOn(HTMLElement.prototype, "focus");
    await open();
    // Spaces pass the browser's own check.
    set('input[name="name"]', "   ");
    await send();
    expect(document.activeElement).toBe($('input[name="name"]'));
    expect(focused).toHaveBeenLastCalledWith({ preventScroll: true });
    expect(scrolled).toHaveBeenLastCalledWith({ block: "center" });
    expect($('[data-missing-field="name"]').textContent).toBe("لازم تعبّي هاي الخانة.");
    expect(orders).toEqual([]);
    vi.restoreAllMocks();
  });
});

describe("the store editor's preview", () => {
  it("never saves a left-behind cart", async () => {
    const saved = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/cart/abandoned");
    await open();
    await wait(2_000);
    expect(saved()).toHaveLength(1);
    cleanup();
    vi.mocked(fetch).mockClear();
    window.history.replaceState(null, "", "/_preview/fixture-store/checkout");
    await open();
    await wait(2_000);
    expect(saved()).toEqual([]);
    window.history.replaceState(null, "", "/");
  });
});
