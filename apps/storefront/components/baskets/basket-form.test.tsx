// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readCustomerMemory, writeCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import type { KnownRecipient } from "@scheniders/sections/helpers/recipient-fields";
import type { PlacedOrder } from "@scheniders/sections/helpers/submit-order";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const goToThankYou = vi.fn<(base: string, order: PlacedOrder, receipt: object) => void>();
vi.mock("@scheniders/sections/helpers/thank-you", () => ({ goToThankYou: (...args: Parameters<typeof goToThankYou>) => goToThankYou(...args) }));

import { BasketForm } from "./basket-form";

const T = "11111111-1111-4111-8111-111111111111";
const KNOWN: KnownRecipient = { name: true, phone: "07•• ••• ••67", address: true, arrivalHours: 24 };
const ZAINAB = { customer_name: "زينب علي", phone: "07701234567", governorate_code: "BG", address_details: "بغداد، شارع فلسطين قرب الجسر" };
const receipt = { items: [], subtotal: 66_500, delivery_fee: 0, total: 66_500 };

const orders = vi.fn<(body: object) => Response>();
let host: HTMLDivElement;
let root: Root;

const open = (known: Partial<KnownRecipient> = {}, mark = "m1") =>
  act(async () =>
    root.render(
      <BasketForm tenantId={T} code="sczc9qm4vw" mark={mark} url="https://shop.example/b/sczc9qm4vw" locale="ar" known={{ ...KNOWN, ...known }} promises={{}} receipt={receipt} whatsapp="07801234567">
        <h1>سلتك جاهزة</h1>
      </BasketForm>,
    ),
  );
const field = (name: string) => host.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name=${name}]`);
/** Taps the button and waits for what comes of it. */
async function press() {
  const button = host.querySelector<HTMLButtonElement>("button[type=submit]")!;
  await act(async () => button.click());
  await vi.waitFor(() => act(async () => expect(button.getAttribute("aria-disabled") !== "true" || goToThankYou.mock.calls.length > 0).toBe(true)));
}
const said = () => host.querySelector("[role=alert]")?.textContent;

beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  orders.mockImplementation(() => Response.json({ success: true, orderId: "o1", orderNumber: "4261", total: 66_500, deliveryFee: 0 }));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => (init?.method === "POST" && url === "/api/basket/order" ? orders(JSON.parse(String(init.body))) : Response.json({ places: [] }))));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("the basket the team sent, ordered", () => {
  it("takes one tap when the team knew it all, and keeps nothing of it on this phone", async () => {
    await open();
    await press();
    expect(orders.mock.calls).toEqual([[{ tenant_id: T, code: "sczc9qm4vw", mark: "m1" }]]);
    expect(goToThankYou.mock.calls).toEqual([["", { orderId: "o1", orderNumber: "4261", total: 66_500, deliveryFee: 0 }, receipt]]);
    expect(readCustomerMemory(T)).toBeNull();
  });

  it("fills in what this phone remembers of the same customer, and sends only what was asked", async () => {
    writeCustomerMemory(T, ZAINAB);
    await open({ address: false, arrivalHours: null });
    expect(field("address")?.value).toBe(ZAINAB.address_details);
    await press();
    expect(orders.mock.calls[0][0]).toEqual({ tenant_id: T, code: "sczc9qm4vw", mark: "m1", address_details: ZAINAB.address_details, governorate_code: "BG" });
  });

  it("does not offer one customer's address on a basket sent to another", async () => {
    writeCustomerMemory(T, { ...ZAINAB, phone: "07701234599" });
    await open({ address: false, arrivalHours: null });
    expect(field("address")?.value).toBe("");
  });

  it("remembers a customer who wrote it all themselves", async () => {
    writeCustomerMemory(T, ZAINAB);
    await open({ name: false, phone: null, address: false, arrivalHours: null });
    localStorage.clear();
    await press();
    expect(orders.mock.calls[0][0]).toMatchObject(ZAINAB);
    expect(readCustomerMemory(T)).toMatchObject(ZAINAB);
  });

  it("shows a basket that changed again before it orders", async () => {
    orders.mockImplementation(() => Response.json({ success: false, stale: "changed" }, { status: 409 }));
    await open();
    await press();
    expect(refresh).toHaveBeenCalledOnce();
    expect(goToThankYou).not.toHaveBeenCalled();
    expect(said()).toBe("تغيّر شي بسلتك. شوف المجموع واضغط مرة ثانية.");
    await open({}, "m2");
    await press();
    expect(orders.mock.calls[1][0]).toMatchObject({ mark: "m2" });
  });

  it("only opens the page again when the basket was ordered or ended meanwhile", async () => {
    orders.mockImplementation(() => Response.json({ success: false, stale: "ordered" }, { status: 409 }));
    await open();
    await press();
    expect(refresh).toHaveBeenCalledOnce();
    expect(said()).toBeUndefined();
  });

  it("sends the customer to the shop's chat with the basket and the address in the message", async () => {
    orders.mockImplementation(() => Response.json({ success: false, error: "المتجر مسكّر اليوم.", paused: true }, { status: 422 }));
    writeCustomerMemory(T, ZAINAB);
    await open({ address: false, arrivalHours: null });
    await press();
    expect(said()).toBe("المتجر مسكّر اليوم.");
    const chat = new URL(host.querySelector<HTMLAnchorElement>("a[href*='wa.me']")!.href);
    expect(chat.pathname).toBe("/9647801234567");
    expect(chat.searchParams.get("text")).toBe(`هلا، أريد أطلب هاي السلة:\nhttps://shop.example/b/sczc9qm4vw\n${ZAINAB.address_details}`);
  });
});
