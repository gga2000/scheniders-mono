// @vitest-environment jsdom
// The tracking page in a look's dress: the same questions, answers and limits
// as the plain card (_order-tracker.test.tsx), drawn over the whole page. What
// is checked here is what only the dress does: whose button leads, what the
// parcel's label says, and the shopper's own order opening by itself.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { LocaleCode } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { writeCustomerMemory } from "./helpers/customer-memory";
import order_tracker from "./order_tracker";
import { TRACKER_STRINGS } from "./order_tracker.strings";

const PHONE = "07712345678";
const NUMBER = "4261224018";
const TENANT_ID = "77777777-7777-4777-8777-777777777777";
const SHOP_NUMBER = "07701928374";

const order = (stage: string, more: Record<string, unknown> = {}) => ({ order_number: NUMBER, status: stage, stage, customer_name: "سارة كاظم", governorate: "BG", ...more });
const row = (stage: string, tail: string, day: string) => ({ order_number: `•••• ${tail}`, stage, placed_at: `${day}T09:00:00Z`, item_count: 2 });

const lookup = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const answers = (body: unknown, status = 200, headers: Record<string, string> = {}) => lookup.mockResolvedValue(new Response(JSON.stringify(body), { status, headers }));
const asked = () => lookup.mock.calls.map(([, init]) => JSON.parse(String(init.body)) as Record<string, unknown>);

interface Shop {
  look?: string;
  locale?: LocaleCode;
  /** The number that reaches the shop; none in some shops. */
  number?: string | null;
}

const open = ({ look = "t1_outfit", locale = "ar", number = SHOP_NUMBER }: Shop = {}) => {
  const runtime = { page_id: "track" as const, breakpoint: "mobile" as const, locale, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") };
  const tenant = { id: TENANT_ID, business_name: "متجر", store_config: { contact: { whatsapp_number: number } } };
  const props = { ...order_tracker.defaultProps, ...(look && { look_id: look }) };
  return render(<StoreBaseProvider base="">{order_tracker.render({ props, ctx: { tenant: tenant as never, runtime, products: [], categories: [] } })}</StoreBaseProvider>);
};

const title = () => screen.getByRole("heading", { level: 1 });
const label = () => document.querySelector("[data-parcel] bdi")?.textContent ?? null;
const fields = () => [...document.querySelectorAll<HTMLInputElement>("form input")];
const bar = () => {
  const el = document.querySelector<HTMLElement>("[data-track-bar]");
  if (!el) throw new Error("no bar");
  return el;
};

const search = async (number?: string) => {
  const [phone, orderNumber] = fields();
  if (!phone || !orderNumber) throw new Error("no form");
  fireEvent.change(phone, { target: { value: PHONE } });
  if (number) fireEvent.change(orderNumber, { target: { value: number } });
  await act(async () => fireEvent.click(within(bar()).getByRole("button")));
};

beforeEach(() => {
  vi.stubGlobal("fetch", lookup);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  lookup.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/track");
  vi.unstubAllGlobals();
});

describe("who gets the dress", () => {
  it("draws the plain card in a shop without a look, or with one this deploy does not know", () => {
    for (const look of ["", "t9_gone"]) {
      open({ look });
      expect(document.querySelector("[data-dressed]")).toBeNull();
      expect(document.querySelector("[data-parcel]")).toBeNull();
      expect(fields()).toHaveLength(2);
      cleanup();
    }
  });
});

describe("before a search", () => {
  it("prints the order number on the parcel as it is typed", () => {
    open();
    expect(title().textContent?.trim()).toBe("تتبّع طلبك");
    expect(label()).toBeNull();
    const number = fields()[1];
    if (!number) throw new Error("no field");
    fireEvent.change(number, { target: { value: "42612" } });
    expect(label()).toBe("42612");
  });

  it("says under the phone number that the phone number is wrong", async () => {
    open();
    answers({ error: "bad phone" }, 400);
    await search();
    const [phone] = fields();
    expect(phone?.getAttribute("aria-invalid")).toBe("true");
    expect(within(phone?.closest("label") as HTMLElement).getByRole("alert").textContent).toBe(TRACKER_STRINGS.errInvalid.ar);
  });

  it("says anything else where the page asks for the number", async () => {
    open();
    answers({ error: "none" }, 404);
    await search(NUMBER);
    expect(screen.getByRole("alert").closest("label")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(TRACKER_STRINGS.errNotFound.ar);
    expect(fields()[0]?.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText(TRACKER_STRINGS.ask.ar)).toBeNull();
  });
});

describe("the answer", () => {
  it("takes the form's place under a title that says where the order is", async () => {
    open();
    answers(order("confirmed"));
    await search(NUMBER);
    // The shop's words end with a mark, which a poster would set as a word.
    expect(title().textContent?.trim()).toBe("طلبك مؤكد");
    expect(document.activeElement).toBe(title());
    expect(document.querySelector("form")).toBeNull();
    expect(label()).toBe(NUMBER);
    expect(document.querySelector("[aria-current=step]")?.textContent).toContain("مؤكد");
    expect(document.querySelectorAll("[data-track-steps] [data-reached]")).toHaveLength(3);
    expect(document.querySelector("[data-order-number]")?.textContent).toContain("سارة كاظم، بغداد");
  });

  it("goes back to the form for another order, and keeps the phone number", async () => {
    open();
    answers(order("placed"));
    await search(NUMBER);
    fireEvent.click(screen.getByRole("button", { name: TRACKER_STRINGS.another.ar }));
    expect(fields().map((f) => f.value)).toEqual([PHONE, ""]);
    expect(label()).toBeNull();
    expect(title().textContent?.trim()).toBe("تتبّع طلبك");
  });

  it("lets a phone's orders be picked, with the masked number on the parcel", async () => {
    open();
    answers({ orders: [row("shipped", "4018", "2026-12-24"), row("delivered", "3287", "2026-11-30")] });
    await search();
    const picks = within(screen.getByRole("group", { name: TRACKER_STRINGS.yourOrders.ar })).getAllByRole("button");
    expect(picks.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    expect(label()).toBe("•••• 4018");
    fireEvent.click(picks[1] as HTMLElement);
    expect(label()).toBe("•••• 3287");
    expect(title().textContent).toContain("شكراً!");
  });

  it("carries no dash in any language, and no mark in a title", async () => {
    for (const locale of ["ar", "en", "ku"] as const) {
      for (const stage of ["placed", "awaiting_confirmation", "confirmed", "shipped", "delivered", "no_response", "on_hold", "cancelled", "returning", "refunded"]) {
        open({ locale });
        answers(order(stage, { confirmation_sent: true, review_product_slug: "white-shirt" }));
        await search(NUMBER);
        expect(document.querySelector("section")?.textContent, `${locale} ${stage}`).not.toMatch(/[—–✓✔]/);
        cleanup();
      }
    }
  });
});

describe("whose button leads", () => {
  const openPage = "افتح صفحة طلبك";
  // Which button the bar holds, whether it is quiet, and what stands beside it.
  const read = () => ({
    leads: bar().querySelector("button, a:not([data-side])")?.textContent?.replace(/arrow_\w+/, "").trim() ?? null,
    quiet: bar().dataset.quiet !== undefined,
    side: bar().querySelector("[data-side]")?.getAttribute("href")?.replace(/^(tel:|https:\/\/wa\.me\/).*/, "$1") ?? null,
    under: document.querySelector("[data-track-says] button")?.textContent?.includes(openPage) ?? false,
  });

  it("the order's own page, while the order moves by itself, with the shop beside it", async () => {
    open();
    answers(order("placed"));
    await search(NUMBER);
    expect(read()).toEqual({ leads: openPage, quiet: false, side: "tel:", under: false });
  });

  it("what the shop needs from the shopper, when it waits on them", async () => {
    open();
    answers(order("awaiting_confirmation", { confirmation_sent: true }));
    await search(NUMBER);
    expect(read()).toMatchObject({ quiet: false, side: null, under: true });
    expect(bar().querySelector("a")?.getAttribute("href")).toContain("https://wa.me/");
  });

  it("the shop, quietly, for a shopper who gave only the phone number", async () => {
    open();
    answers({ orders: [row("placed", "4018", "2026-12-24")] });
    await search();
    expect(read()).toMatchObject({ quiet: true, side: null, under: false });
  });

  it("the order's own page alone, in a shop with no number to reach", async () => {
    open({ number: null });
    answers(order("placed"));
    await search(NUMBER);
    expect(read()).toEqual({ leads: openPage, quiet: false, side: null, under: false });
  });
});

describe("the shopper's own order", () => {
  const remember = (phone = PHONE) => writeCustomerMemory(TENANT_ID, { customer_name: "سارة", phone, governorate_code: "BG", address_details: "شارع فلسطين" });

  it("opens by itself from its link, in the browser it was made in", async () => {
    remember();
    window.history.replaceState(null, "", `/track?order=${NUMBER}`);
    answers(order("shipped"));
    open();
    await waitFor(() => expect(title().textContent?.trim()).toBe("طلبك بالطريق"));
    expect(asked()).toEqual([{ tenant_id: TENANT_ID, phone: PHONE, order_number: NUMBER }]);
  });

  it("asks for nothing without a link, but has the phone number ready", () => {
    remember();
    open();
    expect(fields().map((f) => f.value)).toEqual([PHONE, ""]);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("stays as it was in the plain card: the number is filled in and nothing is asked", () => {
    remember();
    window.history.replaceState(null, "", `/track?order=${NUMBER}`);
    open({ look: "" });
    expect(fields().map((f) => f.value)).toEqual(["", NUMBER]);
    expect(lookup).not.toHaveBeenCalled();
  });
});
