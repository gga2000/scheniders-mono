// @vitest-environment jsdom
// checkout_form — between "the order is saved" and the thank-you page. The cart
// is emptied at once, but the page keeps showing what was ordered, the button
// says so with the order number, and nothing on it starts a second order.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type { CartItem } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { useCart } from "./helpers/cart-store";
import checkout_form, { type Props } from "./checkout_form";
import { fixtureTenant, productRuntime } from "./_pdp-fixtures";

const LINE: CartItem = {
  product_id: "22222222-2222-4222-8222-222222222222",
  variant_id: null,
  name: "عطر تجريبي",
  variant_name: null,
  price: 18000,
  quantity: 2,
  image_url: null,
};

const STYLES: Array<[string, Props]> = [
  ["default", checkout_form.defaultProps],
  ["soft", { ...checkout_form.defaultProps, style: "soft" }],
];

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  useCart.setState({ items: [LINE] });
  vi.stubGlobal("fbq", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useCart.setState({ items: [] });
});

describe.each(STYLES)("checkout_form %s — the order is saved", (_style, props) => {
  it("keeps the order on the page with its number on a shut button, and is an empty cart after a back", async () => {
    const server = vi.fn(async (url: string, init?: RequestInit) =>
      url === "/api/checkout/orders" && init?.method === "POST"
        ? new Response(JSON.stringify({ success: true, orderNumber: "4261224012", total: 36000 }), {
            status: 200,
            headers: { "content-type": "application/json" },
          })
        : new Response("{}", { headers: { "content-type": "application/json" } }),
    );
    vi.stubGlobal("fetch", server);
    const placed = () => server.mock.calls.filter(([url, init]) => url === "/api/checkout/orders" && init?.method === "POST");
    const Section = checkout_form.render;
    const view = render(
      <StoreBaseProvider base="/s/fixture-store">
        <Section
          props={props}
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
    const button = () => q<HTMLButtonElement>('button[type="submit"]');
    const total = button().textContent?.match(/[\d,]+ د\.ع/)?.[0];
    fireEvent.change(q<HTMLInputElement>('input[name="name"]'), { target: { value: "زبون تجريبي" } });
    fireEvent.change(q<HTMLInputElement>('input[name="phone"]'), { target: { value: "07802301677" } });
    fireEvent.change(q<HTMLSelectElement>('select[name="governorate"]'), { target: { value: "BG" } });
    fireEvent.change(q<HTMLInputElement>('input[name="city"]'), { target: { value: "الكرادة" } });
    fireEvent.change(q<HTMLTextAreaElement>('textarea[name="address"]'), { target: { value: "قرب الجسر" } });
    await act(async () => {
      fireEvent.submit(q<HTMLFormElement>("form"));
    });
    await waitFor(() => expect(button().textContent).toContain("طلبك وصلنا!"));
    expect(button().textContent).toContain("4261224012");
    expect(button().getAttribute("aria-disabled")).toBe("true");
    expect(button().disabled).toBe(false);
    expect(useCart.getState().items).toHaveLength(0);
    if (total) expect(button().textContent).toContain(total);

    await act(async () => {
      fireEvent.submit(q<HTMLFormElement>("form"));
    });
    expect(placed()).toHaveLength(1);

    act(() => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });
    expect(view.container.querySelector("form")).toBeNull();
  });
});
