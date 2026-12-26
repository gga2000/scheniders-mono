// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CREDIT_COOKIE, creditCookieValue } from "@scheniders/shared";
import type { SectionTenant } from "@scheniders/sections";
import { useGroupStore } from "@scheniders/sections/group-basket/store";
import { useCart } from "@scheniders/sections/helpers/cart-store";
import { readCustomerMemory, writeCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { handOffPurchase } from "@scheniders/sections/helpers/pixels";
import { goToThankYou } from "@scheniders/sections/helpers/thank-you";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@scheniders/sections/helpers/thank-you", () => ({ goToThankYou: vi.fn() }));
vi.mock("@scheniders/sections/helpers/pixels", async (original) => ({ ...(await original<object>()), handOffPurchase: vi.fn(async () => undefined) }));

import { GroupInside } from "./group-inside";

const T = "11111111-1111-4111-8111-111111111111";
const CODE = "sczc9qm4vw";
const LINK = `https://shop.example/g/${CODE}`;
const SHARED = `سويت سلة وحدة إلنا كلنا، ضيفوا اللي تريدونه:\n${LINK}`;
const tenant = { id: T, slug: "shop", live_offers: null, store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } }, delivery_promise: { baghdad_hours: 24 } } } } as unknown as SectionTenant;
const ITEMS = [
  { product_id: "p1", variant_id: null, name: "انفوي بلو", variant_name: null, price: 30_000, quantity: 2 },
  { product_id: "p2", variant_id: "v1", name: "خير فيوجن", variant_name: "50 مل", price: 20_000, quantity: 1 },
];
const ALI = { customer_name: "علي حسن", phone: "07701234567", governorate_code: "BG", address_details: "بغداد، زيونة شارع الربيعي" };

const orders = vi.fn<(body: Record<string, unknown>) => Response>();
let credit: { left: number; samePhone: boolean };
let host: HTMLDivElement;
let root: Root;

const open = (over: Partial<Parameters<typeof GroupInside>[0]> = {}) =>
  act(async () =>
    root.render(
      <GroupInside tenant={tenant} code={CODE} mark="m1" url={LINK} name="علي" role="host" full={false} items={ITEMS} governorate={null} whatsapp="07801234567" locale="ar" {...over}>
        <h1>سلة علي</h1>
      </GroupInside>,
    ),
  );
const named = (words: string) => [...document.querySelectorAll<HTMLElement>("button, a")].find((el) => el.textContent?.includes(words));
const tap = (words: string) => act(async () => named(words)!.click());
const field = (name: string) => document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name=${name}]`);
const said = () => [...document.querySelectorAll("[role=alert]")].map((line) => line.textContent);
/** Taps «اطلبها» in the sheet and waits for what comes of it. */
async function order() {
  const button = document.querySelector<HTMLButtonElement>("button[type=submit]")!;
  await act(async () => button.click());
  await vi.waitFor(() => act(async () => expect(button.getAttribute("aria-disabled") !== "true" || vi.mocked(goToThankYou).mock.calls.length > 0).toBe(true)));
}

beforeAll(() => {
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
  useGroupStore.setState({ record: { tenantId: T, group: { code: CODE, owner: "علي", names: ["علي", "نور"], pieces: 3, version: 7 }, sent: [], at: 0, aside: [] }, over: null });
  orders.mockImplementation(() => Response.json({ success: true, orderId: "o1", orderNumber: "4261", total: 85_000, deliveryFee: 5000 }));
  credit = { left: 0, samePhone: false };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST" && url === "/api/group-basket/order") return orders(JSON.parse(String(init.body)));
    return Response.json(url === "/api/credit" ? credit : { places: [] });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  Reflect.deleteProperty(navigator, "share");
});

describe("sending the link", () => {
  const share = (how: (data: ShareData) => Promise<void>) => {
    const fn = vi.fn(how);
    Object.defineProperty(navigator, "share", { configurable: true, value: fn });
    return fn;
  };
  /** The link leads to WhatsApp by itself; a tap the page answers does not follow it. */
  const followed = async () => {
    let went = true;
    const watch = (event: Event) => {
      went = !event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener("click", watch);
    await tap("دز الرابط");
    window.removeEventListener("click", watch);
    return went;
  };

  it("goes through the phone's own list of apps, and into WhatsApp where a browser has none", async () => {
    await open({ role: "alone" });
    expect(new URL((named("دز الرابط لأهلك وربعك") as HTMLAnchorElement).href).searchParams.get("text")).toBe(SHARED);
    expect(await followed()).toBe(true);
    const list = share(async () => undefined);
    expect(await followed()).toBe(false);
    expect(list.mock.calls).toEqual([[{ text: SHARED }]]);
  });

  it("is not offered once nobody else fits in", async () => {
    await open();
    expect(named("دز الرابط لواحد ثاني")).toBeDefined();
    await open({ full: true });
    expect(named("دز الرابط")).toBeUndefined();
  });

  it("does nothing more when they close the list, and opens WhatsApp when it fails", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    await open();
    share(async () => {
      throw new DOMException("closed", "AbortError");
    });
    await followed();
    expect(assign).not.toHaveBeenCalled();
    share(async () => {
      throw new DOMException("no", "NotAllowedError");
    });
    await followed();
    expect(assign.mock.calls).toEqual([[`https://wa.me/?text=${encodeURIComponent(SHARED)}`]]);
  });
});

describe("ordering for everybody", () => {
  it("takes two taps on a phone that ordered here before", async () => {
    writeCustomerMemory(T, ALI);
    await open();
    await tap("اطلبها كلها سوا");
    expect(document.body.textContent).toContain("علي حسن، 0770 ••• 4567");
    expect(field("name")).toBeNull();
    await order();
    expect(orders.mock.calls).toHaveLength(1);
    const { event_id, idempotency_key, ...sent } = orders.mock.calls[0][0];
    expect(sent).toEqual({ tenant_id: T, mark: "m1", ...ALI, shown_total: 85_000 });
    expect(idempotency_key).toBeTruthy();
    // The browser's purchase event and the server's are one.
    expect(vi.mocked(handOffPurchase).mock.calls[0][0]).toMatchObject({ tenantId: T, phone: ALI.phone, eventId: event_id, data: { value: 80_000 } });
    expect(vi.mocked(goToThankYou).mock.calls[0].slice(1)).toEqual([
      { orderId: "o1", orderNumber: "4261", total: 85_000, deliveryFee: 5000 },
      {
        items: [{ name: "انفوي بلو", variant: null, qty: 2, price: 30_000 }, { name: "خير فيوجن", variant: "50 مل", qty: 1, price: 20_000 }],
        subtotal: 80_000, delivery_fee: 5000, total: 85_000,
      },
    ]);
    // Done with: the bar on the store's pages goes, with this phone's part.
    expect(useGroupStore.getState().record).toBeNull();
  });

  it("asks a new phone only for what the basket does not know: its name is there", async () => {
    await open();
    await tap("اطلبها كلها سوا");
    expect(field("name")?.value).toBe("علي");
    await order();
    expect(orders).not.toHaveBeenCalled();
    expect(said()).toEqual(["اكتب رقم موبايلك.", "اكتب عنوانك."]);
    expect(document.activeElement).toBe(field("phone"));
  });

  it("keeps what they wrote when they close the sheet, and remembers them after the order", async () => {
    await open();
    await tap("اطلبها كلها سوا");
    const write = (name: string, value: string) =>
      act(async () => {
        const el = field(name)!;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await write("phone", "0770 123 4567");
    await write("address", "بغداد، زيونة شارع الربيعي");
    await act(async () => document.querySelector<HTMLButtonElement>("dialog button")!.click());
    await vi.waitFor(() => act(async () => expect(document.querySelector("dialog")).toBeNull()));
    await tap("اطلبها كلها سوا");
    expect(field("address")?.value).toBe("بغداد، زيونة شارع الربيعي");
    await order();
    expect(orders.mock.calls[0][0]).toMatchObject({ ...ALI, customer_name: "علي" });
    expect(readCustomerMemory(T)).toMatchObject({ ...ALI, customer_name: "علي" });
  });

  it("shows a basket that changed again before it orders", async () => {
    writeCustomerMemory(T, ALI);
    orders.mockImplementation(() => Response.json({ success: false, stale: "changed" }, { status: 409 }));
    await open();
    await tap("اطلبها كلها سوا");
    await order();
    expect(refresh).toHaveBeenCalledOnce();
    expect(said()).toEqual(["تغيّر شي بالسلة. شوف المجموع واضغط مرة ثانية."]);
    expect(goToThankYou).not.toHaveBeenCalled();
    expect(useGroupStore.getState().record).not.toBeNull();
    await open({ mark: "m2", items: ITEMS.slice(0, 1) });
    await order();
    expect(orders.mock.calls[1][0]).toMatchObject({ mark: "m2", shown_total: 65_000 });
  });

  it("only opens the page again when somebody else ordered it meanwhile", async () => {
    writeCustomerMemory(T, ALI);
    orders.mockImplementation(() => Response.json({ success: false, stale: "ordered" }, { status: 409 }));
    await open();
    await tap("اطلبها كلها سوا");
    await order();
    expect(refresh).toHaveBeenCalledOnce();
    expect(said()).toEqual([]);
  });

  it("never orders at a total they did not see", async () => {
    writeCustomerMemory(T, ALI);
    orders.mockImplementationOnce(() => Response.json({ success: false, error: "تغيّر المجموع.", totalChanged: { total: 88_000, deliveryFee: 8000 } }, { status: 409 }));
    await open();
    await tap("اطلبها كلها سوا");
    await order();
    expect(goToThankYou).not.toHaveBeenCalled();
    expect(document.querySelector("dialog")?.textContent).toContain("88,000");
    await order();
    expect(orders.mock.calls[1][0]).toMatchObject({ shown_total: 88_000 });
    expect(goToThankYou).toHaveBeenCalledOnce();
  });

  it("takes the credit off that the shop left on their number, for a phone that came by its link", async () => {
    writeCustomerMemory(T, ALI);
    document.cookie = `${CREDIT_COOKIE}=${creditCookieValue(T, "0123456789abcdef0123")}`;
    credit = { left: 5000, samePhone: true };
    vi.useFakeTimers();
    await open();
    await tap("اطلبها كلها سوا");
    // It asks once the number has stood still for a moment.
    await act(async () => vi.advanceTimersByTimeAsync(300));
    vi.useRealTimers();
    document.cookie = `${CREDIT_COOKIE}=; max-age=0`;
    const sheet = document.querySelector("dialog")!.textContent;
    expect(sheet).toContain("انخصم من هذا الطلب");
    expect(sheet).toContain("رصيدك من المتجر−5,000");
    await order();
    expect(orders.mock.calls[0][0]).toMatchObject({ shown_total: 80_000 });
  });

  it("sends them to the shop's chat with the basket and the address when the store cannot take it", async () => {
    writeCustomerMemory(T, ALI);
    orders.mockImplementation(() => Response.json({ success: false, error: "المتجر مسكّر اليوم.", paused: true }, { status: 422 }));
    await open();
    await tap("اطلبها كلها سوا");
    await order();
    expect(said()).toEqual(["المتجر مسكّر اليوم."]);
    const chat = new URL(document.querySelector<HTMLAnchorElement>("dialog a[href*='wa.me']")!.href);
    expect(chat.pathname).toBe("/9647801234567");
    expect(chat.searchParams.get("text")).toBe(`هلا، نريد نطلب هاي السلة:\n${LINK}\n${ALI.address_details}`);
  });
});
