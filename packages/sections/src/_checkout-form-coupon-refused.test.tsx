// @vitest-environment jsdom
// =====================================================================
// checkout_form — a discount code the store refuses (security week #7)
// =====================================================================
// create_storefront_order refuses a code this phone already used, or one
// whose total cap is reached; the checkout answers 422 with couponRefused and
// places nothing. The cart form must say why in the shopper's language, take
// the code off the cart (keeping every line), and let one more tap place the
// order without it, under a fresh order key.
// =====================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type { CartItem, DiscountCode, LocaleCode } from "@scheniders/shared";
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
  quantity: 2,
  image_url: null,
};
const WELCOME: DiscountCode = { code: "WELCOME10", kind: "fixed", value: 5000 };

/** The order POSTs' bodies, in order; the first is refused, the rest are
 *  answered as an order already in (so the page stays put). */
function stubOrders(couponRefused: "used_by_phone" | "used_up") {
  const bodies: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== "/api/checkout/orders") {
        return new Response("{}", { headers: { "content-type": "application/json" } });
      }
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const body =
        bodies.length === 1
          ? { success: false, error: "رسالة الخادم", couponRefused }
          : { success: true, replayed: true, duplicate: true };
      return new Response(JSON.stringify(body), {
        status: bodies.length === 1 ? 422 : 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  return bodies;
}

function renderForm(locale: LocaleCode) {
  const Section = checkout_form.render;
  const view = render(
    <StoreBaseProvider base="/s/fixture-store">
      <Section
        props={checkout_form.defaultProps}
        ctx={{
          tenant: fixtureTenant,
          runtime: { ...productRuntime, locale, page_id: "checkout" },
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
  fireEvent.change(q<HTMLInputElement>('input[name="name"]'), { target: { value: "زبون تجريبي" } });
  fireEvent.change(q<HTMLInputElement>('input[name="phone"]'), { target: { value: "07802301677" } });
  fireEvent.change(q<HTMLSelectElement>('select[name="governorate"]'), { target: { value: "BG" } });
  fireEvent.change(q<HTMLInputElement>('input[name="city"]'), { target: { value: "الكرادة" } });
  fireEvent.change(q<HTMLTextAreaElement>('textarea[name="address"]'), { target: { value: "قرب الجسر" } });
  const submit = () =>
    act(async () => {
      fireEvent.submit(q<HTMLFormElement>("form"));
    });
  return { view, submit };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  useCart.setState({ items: [LINE], coupon: WELCOME, couponCode: WELCOME.code });
  vi.stubGlobal("fbq", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useCart.setState({ items: [], coupon: null, couponCode: null });
});

const CASES: { locale: LocaleCode; reason: "used_by_phone" | "used_up"; says: string }[] = [
  { locale: "ar", reason: "used_by_phone", says: "سبق استخدام كود الخصم هذا بهذا الرقم، لذا أزلناه من السلة." },
  { locale: "ar", reason: "used_up", says: "انتهت مرات استخدام كود الخصم هذا، لذا أزلناه من السلة." },
  { locale: "en", reason: "used_by_phone", says: "This discount code was already used with this phone number" },
  { locale: "en", reason: "used_up", says: "This discount code has no uses left" },
  { locale: "ku", reason: "used_by_phone", says: "ئەم کۆدی داشکاندنە پێشتر بەم ژمارەیە بەکارهاتووە" },
  { locale: "ku", reason: "used_up", says: "ئەم کۆدی داشکاندنە هیچ جارێکی بەکارهێنانی نەماوە" },
];

describe("checkout_form refused discount code", () => {
  it.each(CASES)("$locale, $reason: says why, drops the code, keeps the cart", async ({ locale, reason, says }) => {
    const bodies = stubOrders(reason);
    const { view, submit } = renderForm(locale);
    await submit();
    await waitFor(() => expect(view.container.textContent).toContain(says));
    // Its own line, not the server's Arabic text.
    expect(view.container.textContent).not.toContain("رسالة الخادم");
    expect(bodies[0]?.coupon_code).toBe("WELCOME10");
    const cart = useCart.getState();
    expect(cart.coupon).toBeNull();
    expect(cart.couponCode).toBeNull();
    expect(cart.items).toEqual([LINE]);
  });

  it("places the next tap without the code, under a new order key", async () => {
    const bodies = stubOrders("used_up");
    const { view, submit } = renderForm("ar");
    await submit();
    await waitFor(() => expect(view.container.textContent).toContain("انتهت مرات استخدام كود الخصم هذا"));
    await submit();
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).not.toHaveProperty("coupon_code");
    expect(bodies[1]?.idempotency_key).not.toBe(bodies[0]?.idempotency_key);
    expect(bodies[1]?.items).toEqual([LINE]);
  });
});
