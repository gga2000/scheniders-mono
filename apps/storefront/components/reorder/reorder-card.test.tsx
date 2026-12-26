// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTACT_WEEKDAYS } from "@scheniders/shared";
import type { SectionTenant } from "@scheniders/sections";
import { EmptyCartOffer, EmptyCartState } from "@scheniders/sections/helpers/empty-cart";
import { useCart } from "@scheniders/sections/helpers/cart-store";
import { readCustomerMemory, writeCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { goToThankYou } from "@scheniders/sections/helpers/thank-you";
import type { LastOrder, ReorderLine } from "@/lib/reorder";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@scheniders/sections/helpers/thank-you", () => ({ goToThankYou: vi.fn() }));
vi.mock("@scheniders/sections/helpers/pixels", async (original) => ({ ...(await original<object>()), handOffPurchase: vi.fn(async () => undefined) }));

import { ReorderCard } from "./reorder-card";

const T = "11111111-1111-4111-8111-111111111111";
const shop = (over: object = {}) => ({ id: T, slug: "shop", live_offers: null, store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } }, delivery_promise: { baghdad_hours: 24 }, ...over } } }) as unknown as SectionTenant;
const line = (id: string, title: string, over: Partial<ReorderLine> = {}): ReorderLine => ({ product_id: id, variant_id: null, quantity: 1, title, variant: null, image: null, unit: null, unit_step: null, most: 100, base: 30_000, tiers: [], wrap: 0, ...over });
const ENVOY = line("p1", "انفوي بلو");
const FUSION = line("p2", "خير فيوجن", { base: 20_000 });
const ZAINAB = { customer_name: "زينب علي", phone: "07701234567", governorate_code: "BG", address_details: "الكرادة، قرب ساحة الحرية" };

const orders = vi.fn<(body: Record<string, unknown>) => Response>();
let forgets: Response;
let host: HTMLDivElement;
let root: Root;

const draw = (last: LastOrder = { lines: [ENVOY, FUSION], customer: ZAINAB }, tenant = shop()) =>
  act(async () => root.render(<ReorderCard tenant={tenant} last={last} governorate={null} whatsapp="07801234567" locale="ar" className="" />));
const words = () => document.body.textContent ?? "";
const named = (text: string) => [...document.querySelectorAll<HTMLElement>("button, a")].filter((el) => el.textContent?.includes(text) || el.getAttribute("aria-label") === text);
const tap = (text: string, which = 0) => act(async () => named(text)[which].click());
const sheet = () => document.querySelector("dialog");
async function openSheet() {
  await tap("نفس الطلب مرة ثانية");
  await vi.waitFor(() => act(async () => expect(sheet()).not.toBeNull()));
}
async function order() {
  const button = document.querySelector<HTMLButtonElement>("button[type=submit]")!;
  await act(async () => button.click());
  await vi.waitFor(() => act(async () => expect(button.getAttribute("aria-disabled") !== "true" || vi.mocked(goToThankYou).mock.calls.length > 0).toBe(true)));
}

beforeAll(async () => {
  // Loaded once here: the first load of the whole order step is slow under the tests.
  await import("./reorder-sheet");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom has the element, not its methods.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useCart.setState({ items: [], coupon: null, couponCode: null });
  orders.mockImplementation(() => Response.json({ success: true, orderId: "o1", orderNumber: "4261", total: 55_000, deliveryFee: 5000 }));
  forgets = new Response(null, { status: 204 });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST" && url === "/api/checkout/orders") return orders(JSON.parse(String(init.body)));
    return url === "/api/forget-me" ? forgets : Response.json(url === "/api/credit" ? { left: 0, samePhone: false } : { places: [] });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("the card", () => {
  it("greets by the first name and names what they had", async () => {
    await draw();
    expect(words()).toContain("هلا زينب، نوّرتنا");
    expect(words()).toContain("آخر طلبك: انفوي بلو وخير فيوجن");
  });

  it("greets nobody by name when the shop's team wrote the details", async () => {
    await draw({ lines: [ENVOY], customer: null });
    expect(words()).toContain("هلا بيك، نوّرتنا");
  });

  it("is not there when nothing of the order is for sale", async () => {
    await draw({ lines: [{ ...ENVOY, most: 0 }], customer: ZAINAB });
    expect(words()).toBe("");
  });

  it("stands under the words of an empty cart", async () => {
    await act(async () => root.render(<EmptyCartOffer offer={<i>card</i>}><EmptyCartState message="ماكو شي بسلتك." locale="ar" soft /></EmptyCartOffer>));
    await act(async () => useCart.persist.rehydrate());
    expect(words()).toMatch(/ماكو شي بسلتك.*card$/);
  });
});

describe("ordering it again", () => {
  it("takes two taps, and leaves the cart as it is", async () => {
    const CART = [{ product_id: "p9", variant_id: null, name: "x", price: 1, quantity: 1 }];
    useCart.setState({ items: CART as never });
    await draw();
    await openSheet();
    expect(sheet()?.textContent).toContain("زينب علي، 0770 ••• 4567");
    await order();
    const { event_id, idempotency_key, ...sent } = orders.mock.calls[0][0];
    expect(event_id && idempotency_key).toBeTruthy();
    expect(sent).toEqual({
      tenant_id: T, ...ZAINAB, city: "بغداد", shown_total: 55_000,
      items: [
        { product_id: "p1", variant_id: null, name: "انفوي بلو", variant_name: null, price: 30_000, quantity: 1 },
        { product_id: "p2", variant_id: null, name: "خير فيوجن", variant_name: null, price: 20_000, quantity: 1 },
      ],
    });
    expect(goToThankYou).toHaveBeenCalledOnce();
    expect(useCart.getState().items).toEqual(CART);
  });

  it("sends a box with its pieces and a wrapped piece with its wrap in the price", async () => {
    await draw({ lines: [{ ...ENVOY, box_pieces: ["p7", "p8"] }, { ...FUSION, gift_wrap: true, wrap: 2000 }], customer: ZAINAB });
    await openSheet();
    await order();
    expect(orders.mock.calls[0][0]).toMatchObject({
      shown_total: 57_000,
      items: [{ box_pieces: [{ product_id: "p7", name: "" }, { product_id: "p8", name: "" }] }, { gift_wrap: true, price: 22_000 }],
    });
  });

  it("orders more of one and none of another, and never nothing", async () => {
    await draw();
    await openSheet();
    await tap("زيادة الكمية", 0);
    await tap("تقليل الكمية", 1);
    expect(sheet()?.textContent).toContain("65,000");
    await tap("تقليل الكمية", 0);
    expect((named("تقليل الكمية")[0] as HTMLButtonElement).disabled).toBe(true);
    await order();
    expect(orders.mock.calls[0][0]).toMatchObject({ shown_total: 35_000, items: [{ product_id: "p1", quantity: 1 }] });
  });

  it("says what ran out and what there is less of, and counts only what they get", async () => {
    await draw({ lines: [{ ...ENVOY, quantity: 3, most: 2 }, { ...FUSION, most: 0 }], customer: ZAINAB });
    await openSheet();
    expect(sheet()?.textContent).toContain("بقى منها 2 بس");
    expect(sheet()?.textContent).toContain("خلص هسه، شلناه من الطلب");
    expect(named("زيادة الكمية")).toHaveLength(1);
    await order();
    expect(orders.mock.calls[0][0]).toMatchObject({ shown_total: 65_000, items: [{ product_id: "p1", quantity: 2 }] });
  });

  it("has no delivery line where it is free", async () => {
    await draw(undefined, shop({ shipping: { default_rate: { fee_iqd: 0 } } }));
    await openSheet();
    expect(sheet()?.textContent).not.toContain("التوصيل");
    expect(sheet()?.textContent).toContain("50,000");
  });

  it("takes the soonest delivery time of a shop that has them", async () => {
    const every = { enabled: true, windows: [{ id: "day", days: CONTACT_WEEKDAYS, from: "00:00", to: "23:59" }] };
    await draw(undefined, shop({ delivery_schedule: every }));
    await openSheet();
    expect(sheet()?.textContent).toContain("وقت التوصيل");
    await order();
    expect(orders.mock.calls[0][0].delivery).toEqual({ date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), window_id: "day" });
  });

  it("takes the details from the phone when the order does not give them", async () => {
    writeCustomerMemory(T, { ...ZAINAB, customer_name: "نور" });
    await draw({ lines: [ENVOY], customer: null });
    await openSheet();
    expect(sheet()?.textContent).toContain("نور، 0770 ••• 4567");
  });

  it("shows an order that changed meanwhile again, and says so when nothing is left", async () => {
    orders.mockImplementation(() => Response.json({ success: false, issues: [{ product_id: "p1", variant_id: null, reason: "unavailable" }] }, { status: 409 }));
    await draw();
    await openSheet();
    await order();
    expect(refresh).toHaveBeenCalledOnce();
    expect(sheet()?.textContent).toContain("تغيّر شي بطلبك. شوف المجموع واضغط مرة ثانية.");
    await draw({ lines: [{ ...ENVOY, most: 0 }], customer: ZAINAB });
    expect(sheet()).toBeNull();
    expect(words()).toContain("اللي طلبته آخر مرة خلص هسه.");
  });
});

describe("somebody else's phone", () => {
  it("forgets them and says so", async () => {
    writeCustomerMemory(T, ZAINAB);
    await draw();
    await openSheet();
    await tap("انسى معلوماتي من هذا الموبايل");
    await vi.waitFor(() => act(async () => expect(words()).toBe("نسينا معلوماتك من هذا الموبايل.")));
    expect(readCustomerMemory(T)).toBeNull();
  });

  it("says when it could not", async () => {
    forgets = new Response(null, { status: 500 });
    await draw();
    await openSheet();
    await tap("انسى معلوماتي من هذا الموبايل");
    await vi.waitFor(() => act(async () => expect(words()).toContain("ما كدرنا نمسح معلوماتك. جرّب مرة ثانية.")));
  });
});
