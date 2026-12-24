// @vitest-environment jsdom
// =====================================================================
// checkout_form on a bad connection: same order key on every try
// =====================================================================
// The cart checkout posts through helpers/submit-order like the product
// page's form: a deadline per attempt and one resend of the same body when
// an attempt is not answered. A shopper who sees the network message and
// taps again replays the same key, so a lost answer never becomes a second
// order.
// =====================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type { CartItem } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { useCart } from "./helpers/cart-store";
import checkout_form from "./checkout_form";
import { fixtureTenant, productRuntime } from "./_pdp-fixtures";

const LINE: CartItem = {
  product_id: "22222222-2222-4222-8222-222222222222",
  variant_id: null,
  name: "عطر تجريبي",
  variant_name: null,
  price: 18000,
  quantity: 1,
  image_url: null,
};

type OrderAnswer = () => Promise<Response>;
const dropped: OrderAnswer = async () => {
  throw new TypeError("Failed to fetch");
};
const answer = (status: number, body: unknown): OrderAnswer => async () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Stub fetch: order POSTs take the given answers in turn, the rest get {}. */
function stubOrders(...answers: OrderAnswer[]) {
  const keys: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== "/api/checkout/orders") {
        return new Response("{}", { headers: { "content-type": "application/json" } });
      }
      const body: unknown = JSON.parse(String(init?.body));
      if (typeof body === "object" && body !== null && "idempotency_key" in body) {
        keys.push(String(body.idempotency_key));
      }
      const next = answers[keys.length - 1] ?? dropped;
      return next();
    }),
  );
  return keys;
}

/** The form as the shopper finds it: `typed` fills every field first. */
function renderForm({ typed = true }: { typed?: boolean } = {}) {
  const Section = checkout_form.render;
  const view = render(
    <StoreBaseProvider base="/s/fixture-store">
      <Section
        props={checkout_form.defaultProps}
        ctx={{
          tenant: fixtureTenant,
          runtime: { ...productRuntime, page_id: "checkout" },
          products: [],
          categories: [],
        }}
      />
    </StoreBaseProvider>,
  );
  const q = <T extends Element>(sel: string): T => {
    const el = view.container.querySelector<T>(sel);
    if (!el) throw new Error(`missing ${sel}`);
    return el;
  };
  if (typed) {
    fireEvent.change(q<HTMLInputElement>('input[name="name"]'), { target: { value: "زبون تجريبي" } });
    fireEvent.change(q<HTMLInputElement>('input[name="phone"]'), { target: { value: "07802301677" } });
    fireEvent.change(q<HTMLSelectElement>('select[name="governorate"]'), { target: { value: "BG" } });
    fireEvent.change(q<HTMLInputElement>('input[name="city"]'), { target: { value: "الكرادة" } });
    fireEvent.change(q<HTMLTextAreaElement>('textarea[name="address"]'), { target: { value: "قرب الجسر" } });
  }
  const submit = () =>
    act(async () => {
      fireEvent.submit(q<HTMLFormElement>("form"));
    });
  return { view, submit };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  useCart.setState({ items: [LINE] });
  vi.stubGlobal("fbq", vi.fn());
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useCart.setState({ items: [] });
});

describe("checkout_form on a bad connection", () => {
  it("resends once with the same key, then says so and keeps the key for the next tap", async () => {
    const keys = stubOrders(dropped, dropped, dropped, dropped);
    const { view, submit } = renderForm();
    await submit();
    await waitFor(() => expect(view.container.textContent).toContain("ما كدرنا نتصل. تأكد من الإنترنت"));
    expect(keys).toHaveLength(2);
    expect(useCart.getState().items).toHaveLength(1);
    await submit();
    await waitFor(() => expect(keys).toHaveLength(4));
    expect(new Set(keys).size).toBe(1);
  });

  it("places the order when the resend after a server error is answered", async () => {
    const keys = stubOrders(
      answer(503, { success: false }),
      answer(200, { success: true, orderNumber: "SH-1", total: 18000 }),
    );
    const { submit } = renderForm();
    await submit();
    await waitFor(() => expect(window.sessionStorage.getItem("schn:last-order")).toContain("SH-1"));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(useCart.getState().items).toHaveLength(0);
  });

  it("keeps what was typed and the order's key across a reload, so the next tap cannot order twice", async () => {
    const keys = stubOrders(dropped, dropped, answer(200, { success: true, orderNumber: "SH-1", total: 18000 }));
    const first = renderForm();
    await first.submit();
    await waitFor(() => expect(first.view.container.textContent).toContain("ما كدرنا نتصل. تأكد من الإنترنت"));
    first.view.unmount();

    const second = renderForm({ typed: false });
    await waitFor(() =>
      expect(second.view.container.querySelector<HTMLInputElement>('input[name="phone"]')?.value).toBe("07802301677"),
    );
    expect(second.view.container.querySelector<HTMLTextAreaElement>('textarea[name="address"]')?.value).toBe("قرب الجسر");
    await second.submit();
    await waitFor(() => expect(window.sessionStorage.getItem("schn:last-order")).toContain("SH-1"));
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
  });

  it("takes a changed cart after a reload as a new order", async () => {
    const keys = stubOrders(dropped, dropped, answer(200, { success: true, orderNumber: "SH-2", total: 36000 }));
    const first = renderForm();
    await first.submit();
    await waitFor(() => expect(keys).toHaveLength(2));
    first.view.unmount();

    useCart.setState({ items: [{ ...LINE, quantity: 2 }] });
    const second = renderForm({ typed: false });
    await second.submit();
    await waitFor(() => expect(keys).toHaveLength(3));
    expect(keys[2]).not.toBe(keys[0]);
  });
});
