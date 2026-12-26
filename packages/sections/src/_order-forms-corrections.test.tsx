// @vitest-environment jsdom
// =====================================================================
// The order forms when the server's numbers differ from the page's
// (order path audit, A5, A8, A9, A12). The shopper is told, the button shows
// the new number, and the next tap goes through: never a silent higher
// charge, never a loop.
// =====================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type { CartItem, LocaleCode } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { useCart } from "./helpers/cart-store";
import { useGiftFlow } from "./helpers/gift-flow-store";
import checkout_form from "./checkout_form";
import gift_flow from "./gift_flow";
import pdp_direct_order from "./pdp_direct_order";
import type { Product } from "./types";
import { fixtureTenant, plainProduct, productCtx, productRuntime } from "./_pdp-fixtures";

interface OrderBody {
  governorate_code: string;
  city: string;
  address_details: string;
  idempotency_key: string;
  shown_total?: number;
  items: Array<{ product_id: string; price: number; quantity: number }>;
}

/** Answer the order POSTs in turn (the last answer repeats); the rest get {}. */
function stubOrders(...answers: Array<[number, unknown] | "lost">): OrderBody[] {
  const sent: OrderBody[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== "/api/checkout/orders" || init?.method !== "POST") return new Response("{}");
      sent.push(JSON.parse(String(init.body)) as OrderBody);
      const next = answers[Math.min(sent.length, answers.length) - 1];
      if (next === undefined || next === "lost") throw new TypeError("Failed to fetch");
      return new Response(JSON.stringify(next[1]), { status: next[0] });
    }),
  );
  return sent;
}

const digits = (n: number) => n.toLocaleString("en-US");
const q = <T extends Element>(sel: string): T => {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};
const type = (sel: string, value: string) => fireEvent.change(q(sel), { target: { value } });
const text = () => document.body.textContent ?? "";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal("fbq", vi.fn());
  // Not in jsdom.
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useCart.setState({ items: [], coupon: null, couponCode: null });
});

const shippingTenant = {
  ...fixtureTenant,
  store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } } } },
} as unknown as typeof fixtureTenant;

describe("checkout_form", () => {
  const LINE: CartItem = {
    product_id: plainProduct.id,
    variant_id: null,
    name: plainProduct.name,
    variant_name: null,
    price: 18000,
    quantity: 1,
    image_url: null,
  };

  function mount(locale: LocaleCode = "ar") {
    useCart.setState({ items: [LINE] });
    const Section = checkout_form.render;
    render(
      <StoreBaseProvider base="">
        <Section
          props={{ ...checkout_form.defaultProps, require_notes: true }}
          ctx={{ tenant: shippingTenant, runtime: { ...productRuntime, locale, page_id: "checkout" }, products: [], categories: [] }}
        />
      </StoreBaseProvider>,
    );
    type('input[name="name"]', "زبون");
    type('input[name="phone"]', "07802301677");
    type('textarea[name="address"]', "بغداد، الكرادة، قرب الجسر");
    type('textarea[name="notes"]', "الطابق الثاني");
  }
  const submit = () =>
    act(async () => {
      fireEvent.submit(q("form"));
    });

  it("shows a higher total and sends it with the next tap", async () => {
    const sent = stubOrders([422, { success: false, error: "x", totalChanged: { total: 25000, goods: 18000, deliveryFee: 7000 } }]);
    mount();
    await submit();
    await waitFor(() => expect(text()).toContain("صار مجموع طلبك"));
    expect(sent[0].shown_total).toBe(23000);
    expect(q('button[type="submit"]').textContent).toContain(digits(25000));
    await submit();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].shown_total).toBe(25000);
    expect(sent[1].idempotency_key).toBe(sent[0].idempotency_key);
  });

  it("goes back to its own total once the shopper changes the order", async () => {
    const sent = stubOrders([422, { success: false, totalChanged: { total: 25000, goods: 18000, deliveryFee: 7000 } }]);
    mount();
    await submit();
    await waitFor(() => expect(text()).toContain("صار مجموع طلبك"));
    type('select[name="governorate"]', "BA");
    await submit();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].shown_total).toBe(23000);
  });

  it("takes an ended code off the cart and says so", async () => {
    stubOrders([422, { success: false, totalChanged: { total: 23000, goods: 18000, deliveryFee: 5000, couponEnded: true } }]);
    mount();
    act(() => useCart.getState().setCoupon({ code: "OLD", kind: "fixed", value: 3000 } as never));
    await submit();
    await waitFor(() => expect(text()).toContain("كود الخصم ما عاد يشتغل"));
    expect(useCart.getState().couponCode).toBeNull();
  });

  it("after a lost answer, the same order keeps its key and a corrected one gets a new key", async () => {
    const sent = stubOrders("lost");
    mount();
    const tap = async (posts: number) => {
      await submit();
      await waitFor(() => expect(sent).toHaveLength(posts));
      await waitFor(() => expect(text()).toContain("ما كدرنا نتصل"));
    };
    await tap(2);
    await tap(4);
    type('textarea[name="address"]', "بغداد، الكرادة، عنوان مصحّح");
    await tap(6);
    const keys = sent.map((b) => b.idempotency_key);
    expect(new Set(keys.slice(0, 4)).size).toBe(1);
    expect(keys[4]).not.toBe(keys[0]);
  });

  it("names a blank name and long notes before sending anything", async () => {
    const sent = stubOrders([200, { success: true }]);
    mount();
    type('textarea[name="notes"]', "ا".repeat(501));
    await submit();
    expect(text()).toContain("الملاحظات طويلة");
    type('textarea[name="notes"]', "الطابق الثاني");
    type('input[name="name"]', "   ");
    await submit();
    expect([...document.querySelectorAll("[data-missing-field]")].map((line) => line.getAttribute("data-missing-field"))).toEqual(["name"]);
    expect(document.activeElement).toBe(q('input[name="name"]'));
    expect(sent).toHaveLength(0);
  });

  it("sends the address as written, with the governorate it names", async () => {
    const sent = stubOrders([200, { success: true, duplicate: true }]);
    mount();
    type('textarea[name="address"]', "البصرة، العشار، يم جسر المقام");
    await submit();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ governorate_code: "BA", city: "البصرة", address_details: "البصرة، العشار، يم جسر المقام" });
  });

  it("asks for the governorate the address does not say, then orders with the picked one", async () => {
    const sent = stubOrders([200, { success: true, duplicate: true }]);
    mount();
    type('textarea[name="address"]', "حي الجامعة قرب الجامع");
    await submit();
    await waitFor(() => expect(document.activeElement).toBe(q('select[name="governorate"]')));
    expect(text()).toContain("اختار المحافظة.");
    expect(sent).toHaveLength(0);
    type('select[name="governorate"]', "NI");
    expect(text()).not.toContain("اختار المحافظة.");
    await submit();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ governorate_code: "NI", city: "نينوى", address_details: "حي الجامعة قرب الجامع" });
  });

  it("asks for more than a governorate", async () => {
    const sent = stubOrders([200, { success: true }]);
    mount();
    type('textarea[name="address"]', "بغداد");
    await submit();
    await waitFor(() => expect(text()).toContain("كمّل العنوان"));
    expect(document.activeElement).toBe(q('textarea[name="address"]'));
    expect(sent).toHaveLength(0);
    type('textarea[name="address"]', "بغداد، الكرادة");
    expect(text()).not.toContain("كمّل العنوان");
  });

  it("tells an English shopper the store is paused, with its WhatsApp", async () => {
    stubOrders([422, { success: false, paused: true, error: "المتجر", storeWhatsapp: "07800000001" }]);
    mount("en");
    await submit();
    await waitFor(() => expect(text()).toContain("isn't taking new orders right now. Message the store on WhatsApp at 07800000001"));
  });
});

describe("pdp_direct_order", () => {
  const ADD_ON: Product = { ...plainProduct, id: "33333333-3333-4333-8333-333333333333", name: "عينة", price: 6000 };
  const product: Product = {
    ...plainProduct,
    price_tiers: [{ min_quantity: 2, price: 15000 }],
    order_bumps: [{ product_id: plainProduct.id, bump_product_id: ADD_ON.id, discount_percentage: 50 }],
    order_bump_products: [ADD_ON],
  };

  function mount() {
    const Section = pdp_direct_order.render;
    render(
      <StoreBaseProvider base="">
        <Section props={pdp_direct_order.defaultProps} ctx={productCtx(product, { tenant: shippingTenant })} />
      </StoreBaseProvider>,
    );
    type('input[name="name"]', "زبون");
    type('input[name="phone"]', "07802301677");
    type('form#direct-order textarea[name="address"]', "بغداد، الكرادة، قرب الجسر");
  }
  const submit = () =>
    act(async () => {
      fireEvent.submit(q("form#direct-order"));
    });

  it("adopts the server's price where a stale quantity break applied", async () => {
    const sent = stubOrders([422, { success: false, issues: [{ product_id: product.id, variant_id: null, reason: "price_changed", new_price: 17000 }] }]);
    mount();
    fireEvent.click(q('button[aria-label="زيادة الكمية"]'));
    await submit();
    await waitFor(() => expect(text()).toContain("تغيّر السعر إلى"));
    expect(sent[0].items[0]).toMatchObject({ price: 15000, quantity: 2 });
    await submit();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].items[0]).toMatchObject({ price: 17000, quantity: 2 });
    expect(sent[1].shown_total).toBe(39000);
  });

  it("drops an add-on that ended, says so, and does not offer it again", async () => {
    const sent = stubOrders([422, { success: false, issues: [{ product_id: ADD_ON.id, variant_id: null, reason: "price_changed", new_price: 6000 }] }]);
    mount();
    fireEvent.click(q('[data-layer="bump"] input'));
    await submit();
    await waitFor(() => expect(text()).toContain("عرض الإضافة انتهى"));
    expect(sent[0].items).toHaveLength(2);
    expect(document.querySelector('[data-layer="bump"]')).toBeNull();
    await submit();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].items.map((i) => i.product_id)).toEqual([product.id]);
  });

  it("keeps the add-on when it was only refused because the product's own price moved", async () => {
    const sent = stubOrders([
      422,
      {
        success: false,
        issues: [
          { product_id: product.id, variant_id: null, reason: "price_changed", new_price: 19000 },
          { product_id: ADD_ON.id, variant_id: null, reason: "price_changed", new_price: 6000 },
        ],
      },
    ]);
    mount();
    fireEvent.click(q('[data-layer="bump"] input'));
    await submit();
    await waitFor(() => expect(text()).toContain("تغيّر السعر إلى"));
    await submit();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].items.map((i) => i.price)).toEqual([19000, 3000]);
  });

  it("shows a higher total and sends it with the next tap", async () => {
    const sent = stubOrders([422, { success: false, totalChanged: { total: 25000, goods: 18000, deliveryFee: 7000 } }]);
    mount();
    await submit();
    await waitFor(() => expect(text()).toContain("صار مجموع طلبك"));
    expect(sent[0].shown_total).toBe(23000);
    await submit();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].shown_total).toBe(25000);
  });
});

describe("gift_flow", () => {
  const base = { stock_quantity: 10, reserved_quantity: 0, is_archived: false, image_url: null, occasions: [] };
  const bouquet = { ...base, id: "bouquet", slug: "bouquet", name: "باقة ورد", price: 45000 } as unknown as Product;
  const candles = { ...base, id: "candles", slug: "candles", name: "شموع", price: 10000, gift_addon: true } as unknown as Product;

  const next = () => {
    const buttons = document.querySelectorAll<HTMLButtonElement>("[data-gift-step] > button");
    fireEvent.click(buttons[buttons.length - 1]);
  };
  /** The recipient's step filled in, and its button tapped. */
  function sayWho(address: string) {
    const Section = gift_flow.render;
    render(
      <StoreBaseProvider base="">
        <Section
          props={gift_flow.defaultProps}
          ctx={{ tenant: shippingTenant, runtime: { ...productRuntime, page_id: "home" }, products: [bouquet, candles], categories: [] }}
        />
      </StoreBaseProvider>,
    );
    act(() => useGiftFlow.getState().open("bouquet"));
    next();
    type('[data-gift-step="who"] input:not([type="tel"])', "سارة");
    type('[data-gift-step="who"] input[type="tel"]', "07803334444");
    type('[data-gift-step="who"] textarea', address);
    next();
  }
  async function sayFrom() {
    await waitFor(() => q('[data-gift-step="you"]'));
    type('[data-gift-step="you"] input:not([type="tel"])', "علي");
    type('[data-gift-step="you"] input[type="tel"]', "07802301677");
    fireEvent.click(q('[data-gift-extra="candles"]'));
  }
  async function openAtSend() {
    sayWho("بغداد، الكرادة، قرب الجسر");
    await sayFrom();
  }
  const send = () =>
    act(async () => {
      fireEvent.click(q("[data-gift-send]"));
    });

  it("asks for the governorate the recipient's address does not say, then sends the gift there", async () => {
    const sent = stubOrders([200, { success: true, orderNumber: "7" }]);
    sayWho("حي الجامعة قرب الجامع");
    await waitFor(() => expect(document.activeElement).toBe(q('[data-gift-step="who"] select')));
    expect(text()).toContain("اختار المحافظة.");
    type('[data-gift-step="who"] select', "NI");
    next();
    await sayFrom();
    await send();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ governorate_code: "NI", city: "نينوى", address_details: "حي الجامعة قرب الجامع" });
  });

  it("asks for more than a governorate before the gift goes on", async () => {
    sayWho("بغداد");
    await waitFor(() => expect(text()).toContain("كمّل العنوان"));
    expect(document.querySelector('[data-gift-step="you"]')).toBeNull();
  });

  it("adopts the server's price for the gift", async () => {
    const sent = stubOrders([422, { success: false, issues: [{ product_id: "bouquet", variant_id: null, reason: "price_changed", new_price: 50000 }] }]);
    await openAtSend();
    await send();
    await waitFor(() => expect(text()).toContain("تغيّر سعر «باقة ورد»"));
    await send();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].items.map((i) => i.price)).toEqual([50000, 10000]);
    expect(sent[1].shown_total).toBe(65000);
    expect(sent[1].idempotency_key).not.toBe(sent[0].idempotency_key);
  });

  it("drops an extra that is no longer sold and says so", async () => {
    const sent = stubOrders([422, { success: false, issues: [{ product_id: "candles", variant_id: null, reason: "unavailable" }] }]);
    await openAtSend();
    await send();
    await waitFor(() => expect(text()).toContain("«شموع» ما بقى متوفر"));
    await send();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].items.map((i) => i.product_id)).toEqual(["bouquet"]);
  });

  it("shows a higher total and sends it with the next tap", async () => {
    const sent = stubOrders([422, { success: false, totalChanged: { total: 62000, goods: 55000, deliveryFee: 7000 } }]);
    await openAtSend();
    await send();
    await waitFor(() => expect(text()).toContain("صار مجموع طلبك"));
    expect(q("[data-gift-summary]").textContent).toContain(digits(62000));
    await send();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map((b) => b.shown_total)).toEqual([60000, 62000]);
  });
});
