// order_tracker: the status panel is pure, so every stage can be rendered
// statically and its promises checked. (No DOM lib in this package.)

import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CUSTOMER_ORDER_STAGES,
  DEFAULT_NARRATIVES,
  resolveNarrative,
  type CustomerOrderStage,
} from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { resolveTrackerContact } from "./helpers/whatsapp";
import {
  OrderStatusPanel,
  PhoneOrderList,
  classifyLookupFailure,
  firstStageChange,
  isLive,
  lookupErrorText,
  orderNarrative,
  orderToShow,
  parseLookup,
  requestLookup,
  phoneOrderAsResult,
  phoneRowKey,
  safeLinkTarget,
  stageOf,
  type OrderResult,
  type PhoneOrder,
} from "./order_tracker.client";

const ORDER: OrderResult = { order_number: "4260910007", status: "placed", review_product_slug: "فيوجن" };

/** The store's channels the panel is drawn with, unless a test says otherwise. */
const CHANNELS = { call: "0770 123 4567", whatsapp: "07701234567" };

function panel(
  stage: CustomerOrderStage,
  over: Partial<Parameters<typeof OrderStatusPanel>[0]> = {},
): string {
  const narrative = resolveNarrative(stage, "ar", undefined, {
    call: over.phone === undefined ? CHANNELS.call : over.phone,
    whatsapp: over.whatsapp === undefined ? CHANNELS.whatsapp : over.whatsapp,
    confirmationSent: false,
    doorCash: "collect",
  });
  return renderToStaticMarkup(
    React.createElement(
      StoreBaseProvider,
      { base: "", children: null },
      React.createElement(OrderStatusPanel, {
        order: ORDER,
        narrative,
        showTimeline: true,
        locale: "ar",
        whatsapp: "07701234567",
        phone: "0770 123 4567",
        ...over,
      }),
    ),
  );
}

describe("stageOf", () => {
  it("prefers the RPC's stage over the coarse bucket", () => {
    expect(stageOf({ order_number: "x", status: "confirmed", stage: "awaiting_confirmation" }))
      .toBe("awaiting_confirmation");
  });

  it("falls back to the bucket for an older lookup response", () => {
    // Deploy skew: route + RPC not yet updated. The four buckets are stage
    // names, so the panel still works — coarsely.
    expect(stageOf({ order_number: "x", status: "shipped" })).toBe("shipped");
    expect(stageOf({ order_number: "x", status: "placed" })).toBe("placed");
  });
});

describe("OrderStatusPanel", () => {
  it("renders the merchant's words for every stage", () => {
    for (const stage of CUSTOMER_ORDER_STAGES) {
      const html = panel(stage);
      expect(html, stage).toContain(DEFAULT_NARRATIVES[stage].title_i18n.ar);
      expect(html, stage).toContain(`data-stage="${stage}"`);
    }
  });

  it("fills the tenant's number into the placed-stage 'call us' line", () => {
    expect(panel("placed")).toContain("0770 123 4567");
    expect(panel("placed")).not.toContain("{contact}");
  });

  it("links the WhatsApp CTA to the tenant's number with the order number prefilled", () => {
    const html = panel("awaiting_confirmation");
    expect(html).toMatch(/https:\/\/wa\.me\/\d+\?text=4260910007/);
  });

  it("shows the day and the pieces for an order a phone alone found, and sends words instead of its dots", () => {
    const row = { ...ROWS[0], stage: "awaiting_confirmation" };
    const html = panel("awaiting_confirmation", { order: phoneOrderAsResult(row), row });
    expect(html).toContain("تاريخ الطلب");
    expect(html).toContain("30 تشرين الأول");
    expect(html).toContain("قطعتين");
    expect(html).not.toContain("رقم الطلب");
    expect(html).not.toContain("•");
    expect(html).toContain(`?text=${encodeURIComponent("هلا، أسأل عن طلبي")}`);
  });

  it("links 'rate your order' to the ordered product's reviews", () => {
    expect(panel("delivered")).toContain("/products/%D9%81%D9%8A%D9%88%D8%AC%D9%86#reviews");
  });

  it("drops the review button when there is no product to review", () => {
    const html = panel("delivered", { order: { order_number: "x", status: "delivered" } });
    expect(html).not.toContain("#reviews");
  });

  it("marks the current rung on the happy path", () => {
    const html = panel("shipped");
    expect(html).toContain('aria-current="step"');
    // Four rungs reached (placed → shipped), delivered not yet: three behind
    // it are ticked and the road is filled three quarters of the way.
    expect(html.split(">check<").length - 1).toBe(3);
    expect(html).toContain("scaleX(0.75)");
  });

  it("fills the road from the reading edge", () => {
    expect(panel("shipped")).toContain("origin-right");
    expect(panel("shipped", { locale: "en" })).toContain("origin-left");
  });

  it("ticks every stop of an order that arrived", () => {
    const html = panel("delivered");
    expect(html.split(">check<").length - 1).toBe(5);
    expect(html).toContain('aria-current="step"');
  });

  it("draws no road for an order that is over, and no colour of one on its way", () => {
    for (const stage of ["cancelled", "refunded"] as const) expect(panel(stage), stage).not.toContain("data-order-road");
    // Nor for a return, wherever it stands: its road runs the other way.
    for (const stage of ["pickup", "no_response"] as const) {
      expect(panel(stage, { order: { ...ORDER, is_return: true } }), stage).not.toContain("data-order-road");
    }
    expect(panel("no_response")).toContain("data-order-road");
    const background = (stage: CustomerOrderStage) => /background-color:([^"]*)"/.exec(panel(stage))?.[1];
    expect(background("cancelled")).toContain("--bk-ink");
    expect(background("shipped")).toContain("--bk-accent");
  });

  it("puts the mark of what it opens on the button, and no new tab for a call", () => {
    const whatsapp = panel("awaiting_confirmation");
    expect(whatsapp).toMatch(/<a href="https:\/\/wa\.me[^>]*target="_blank"/);
    expect(whatsapp).not.toContain("arrow_back");
    const call = panel("placed");
    expect(call).toContain(">call<");
    expect(call).toMatch(/<a href="tel:07701234567"(?![^>]*target)/);
  });

  it("speaks Kurdish to a Kurdish shopper: the words, the stops and the day", () => {
    const row = { ...ROWS[0], stage: "shipped" };
    const html = panel("shipped", {
      locale: "ku",
      narrative: resolveNarrative("shipped", "ku", undefined, { ...CHANNELS, confirmationSent: false, doorCash: "collect" }),
      order: phoneOrderAsResult(row),
      row,
    });
    expect(html).toContain("داواکارییەکەت لە ڕێگایە");
    expect(html).toContain("گەیەندرا");
    expect(html).toContain("30ی تشرینی یەکەم");
    expect(html).not.toMatch(/طلب|بالطريق/);
  });

  it("lights no current rung for an order that left the happy path", () => {
    // A cancelled order is not "at" any step; the banner says what happened.
    expect(panel("cancelled")).not.toContain('aria-current="step"');
  });

  it("shows a COD refusal as having been shipped, then coming back", () => {
    const html = panel("returning");
    expect(html).toContain(DEFAULT_NARRATIVES.returning.title_i18n.ar);
    // shipped rung reached (its icon renders), so the customer sees it did go out
    expect(html).toContain("local_shipping");
    expect(html).not.toContain('aria-current="step"');
  });

  it("never invents an ETA", () => {
    for (const stage of CUSTOMER_ORDER_STAGES) {
      expect(panel(stage), stage).not.toMatch(/\d+\s*(دقيقة|ساعة|minute|hour)/);
    }
  });
});

describe("the words for an order of this store", () => {
  // mithal, read from prod (SELECT only): no number anywhere, commerce null.
  // Staff move its orders to contacted by hand; it has never sent a WhatsApp.
  const NO_NUMBER = { call: null, whatsapp: null };
  const contacted: OrderResult = { order_number: "4261100001", status: "confirmed", stage: "awaiting_confirmation" };

  it("names WhatsApp only for an order whose confirmation the send log shows went out", () => {
    const quiet = orderNarrative(contacted, "ar", null, CHANNELS);
    expect([quiet.title, quiet.body, quiet.next].join(" ")).not.toContain("واتساب");
    const sent = orderNarrative({ ...contacted, confirmation_sent: true }, "ar", null, CHANNELS);
    expect(sent.body).toContain("دزينالك رسالة على واتساب");
    expect(sent.cta?.label).toBe("أكّد على واتساب");
  });

  it("asks for cash only on an order that has some to pay, and promises a return its own", () => {
    const next = (over: Partial<OrderResult>) => orderNarrative({ ...ORDER, stage: "shipped", ...over }, "ar", null, CHANNELS).next;
    expect(next({ door_cash: "collect" })).toBe("تدفع نقداً عند الاستلام.");
    expect(next({ door_cash: "none" })).toBeNull();
    // An answer without it: nearly every order here is paid at the door.
    expect(next({})).toBe("تدفع نقداً عند الاستلام.");
    expect(next({ stage: "pickup", door_cash: "pay" })).toBe("من ياخذه يسلّمك فلوس الإرجاع نقداً.");
    const row: PhoneOrder = { order_number: "•••", stage: "pickup", placed_at: "2026-12-20T09:00:00+00:00", item_count: 1, door_cash: "pay", is_return: true };
    expect(phoneOrderAsResult(row)).toMatchObject({ door_cash: "pay", is_return: true });
  });

  it("keeps the send log's answer for each order of a phone's list", () => {
    const row: PhoneOrder = { order_number: "•••", stage: "awaiting_confirmation", placed_at: "2026-11-29T09:00:00+00:00", item_count: 1, confirmation_sent: true };
    expect(phoneOrderAsResult(row).confirmation_sent).toBe(true);
    expect(parseLookup({ orders: [row] })).toEqual({ kind: "list", orders: [row] });
  });

  it("leaves a store with no number no dead end: no WhatsApp it never sent, no ask to write in, no button", () => {
    const html = panel("awaiting_confirmation", { phone: null, whatsapp: null });
    expect(html).toContain("تواصلنا وياك على رقمك حتى نأكد الطلب. ردّ علينا حتى نكمل.");
    expect(html).not.toContain("واتساب");
    expect(html).not.toContain("اكتبلنا");
    expect(html).not.toMatch(/wa\.me|tel:/);
    expect(orderNarrative(contacted, "ar", null, NO_NUMBER).cta).toBeNull();
  });

  it("rings a store that has a number but no WhatsApp", () => {
    const html = panel("no_response", { whatsapp: null });
    expect(html).toContain('href="tel:07701234567"');
    expect(html).toContain("اتصل بينا");
    expect(html).not.toContain("واتساب");
  });
});

describe("resolveTrackerContact", () => {
  it("prefers the store's call number, then its WhatsApp number, then contact_phone", () => {
    expect(resolveTrackerContact({ store_config: { contact: { phone_number: "07701112233", whatsapp_number: "07804445566" } } }))
      .toBe("07701112233");
    expect(resolveTrackerContact({ store_config: { contact: { whatsapp_number: "07804445566" } } })).toBe("07804445566");
    expect(resolveTrackerContact({ store_config: null, contact_phone: "07507778899" })).toBe("07507778899");
  });

  it("skips a placeholder number and returns null when nothing plausible is set", () => {
    expect(resolveTrackerContact({ store_config: { contact: { phone_number: "9647700000000", whatsapp_number: "07804445566" } } }))
      .toBe("07804445566");
    expect(resolveTrackerContact({ store_config: { contact: {} } })).toBeNull();
    expect(resolveTrackerContact(null)).toBeNull();
  });

  it("prefers the structured commerce.contact call number, normalized, over every legacy field", () => {
    expect(
      resolveTrackerContact({
        store_config: { contact: { phone_number: "07701112233", whatsapp_number: "07804445566" } },
        contact_phone: "07507778899",
        store_config_v2: { commerce: { contact: { call_number: "+9647779703832" } } },
      }),
    ).toBe("07779703832");
  });

  it("ignores an unusable structured number and keeps the legacy chain", () => {
    expect(
      resolveTrackerContact({
        store_config: { contact: { phone_number: "07701112233" } },
        store_config_v2: { commerce: { contact: { call_number: "0123" } } },
      }),
    ).toBe("07701112233");
    expect(
      resolveTrackerContact({ store_config_v2: { commerce: null }, contact_phone: "07507778899" }),
    ).toBe("07507778899");
  });
});

describe("safeLinkTarget", () => {
  it("keeps a same-site path and an http(s) URL", () => {
    expect(safeLinkTarget("/pages/returns")).toBe("/pages/returns");
    expect(safeLinkTarget(" https://example.com/x ")).toBe("https://example.com/x");
  });

  it("drops script, data and protocol-relative targets", () => {
    for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "//evil.example", "/\\evil.example", "", "   "]) {
      expect(safeLinkTarget(bad), bad).toBeNull();
    }
    expect(safeLinkTarget(undefined)).toBeNull();
  });
});

const ROWS: [PhoneOrder, PhoneOrder] = [
  { order_number: "•••", stage: "shipped", placed_at: "2026-10-30T09:00:00+00:00", item_count: 2 },
  { order_number: "•••", stage: "delivered", placed_at: "2026-10-01T09:00:00+00:00", item_count: 1 },
];

describe("phone-only lookup", () => {
  it("parses the list and the single shapes, and rejects anything else", () => {
    expect(parseLookup({ orders: ROWS })).toEqual({ kind: "list", orders: ROWS });
    expect(parseLookup({ order_number: "1", status: "placed" })).toEqual({
      kind: "single",
      order: { order_number: "1", status: "placed" },
    });
    expect(parseLookup({ orders: [] })).toBeNull();
    expect(parseLookup({ orders: [{ order_number: 1 }] })).toBeNull();
    expect(parseLookup(null)).toBeNull();
  });

  it("stays live while any order can still move, and stops once all are final", () => {
    expect(isLive({ kind: "list", orders: ROWS })).toBe(true);
    expect(isLive({ kind: "list", orders: [ROWS[1]] })).toBe(false);
    expect(isLive({ kind: "single", order: { order_number: "x", status: "placed", stage: "cancelled" } })).toBe(false);
    expect(isLive(null)).toBe(false);
  });

  it("finds the order whose stage moved between two answers", () => {
    const after = { kind: "list" as const, orders: [{ ...ROWS[0], stage: "delivered" }, ROWS[1]] as [PhoneOrder, PhoneOrder] };
    expect(firstStageChange({ kind: "list", orders: ROWS }, after)?.stage).toBe("delivered");
    expect(firstStageChange({ kind: "list", orders: ROWS }, { kind: "list", orders: ROWS })).toBeNull();
  });

  it("tells apart two orders whose masked numbers match", () => {
    const twin: [PhoneOrder, PhoneOrder] = [ROWS[0], { ...ROWS[0], placed_at: "2026-09-01T09:00:00+00:00", stage: "placed" }];
    expect(phoneRowKey(twin[0])).not.toBe(phoneRowKey(twin[1]));
    const after = { kind: "list" as const, orders: [twin[0], { ...twin[1], stage: "confirmed" }] as [PhoneOrder, PhoneOrder] };
    expect(firstStageChange({ kind: "list", orders: twin }, after)?.stage).toBe("confirmed");
  });

  it("lists day, piece count and stage — and never a name or the dots of a hidden number", () => {
    const html = renderToStaticMarkup(
      React.createElement(PhoneOrderList, {
        orders: ROWS,
        selected: phoneRowKey(ROWS[0]),
        onSelect: () => undefined,
        locale: "ar",
        titleOf: (row) => orderNarrative(phoneOrderAsResult(row), "ar", null, { call: null, whatsapp: null }).title,
      }),
    );
    expect(html).not.toContain("•");
    expect(html).toContain("قطعتين");
    expect(html).toContain("قطعة وحدة");
    expect(html).toContain("30 تشرين الأول");
    expect(html).toContain(DEFAULT_NARRATIVES.shipped.title_i18n.ar);
    expect(html).toContain('aria-pressed="true"');
    // Arabic rows start at the right edge without setting dir.
    expect(html).toContain("flex-row-reverse");
    expect(html).not.toMatch(/\sdir=/);
  });

  it("opens on the order still on its way, before a newer one that is over", () => {
    const over = { ...ROWS[0], stage: "cancelled" };
    const moving = { ...ROWS[1], stage: "shipped" };
    expect(orderToShow([over, moving])).toBe(moving);
    expect(orderToShow([over, ROWS[1]])).toBe(over);
  });

  it("gives two orders of one day their times", () => {
    const list = (orders: PhoneOrder[]) =>
      renderToStaticMarkup(
        React.createElement(PhoneOrderList, { orders, selected: "", onSelect: () => undefined, locale: "ar", titleOf: () => "x" }),
      );
    const evening = { ...ROWS[0], placed_at: "2026-10-30T18:30:00+00:00" };
    expect(list([evening, ROWS[0], ROWS[1]])).toMatch(/30 تشرين الأول، 9:30 م.*30 تشرين الأول، 12:00 م.*>1 تشرين الأول</);
    expect(list(ROWS)).not.toMatch(/\d:\d\d/);
    expect(panel("shipped", { order: phoneOrderAsResult(evening), row: evening, among: [evening, ROWS[0]] })).toContain("9:30 م");
  });

  it("says that a full list is only the latest five", () => {
    const orders = Array.from({ length: 5 }, (_, i) => ({ ...ROWS[0], placed_at: `2026-10-0${i + 1}T09:00:00+00:00` }));
    const html = (rows: PhoneOrder[]) =>
      renderToStaticMarkup(
        React.createElement(PhoneOrderList, { orders: rows, selected: "", onSelect: () => undefined, locale: "ar", titleOf: () => "x" }),
      );
    expect(html(orders)).toContain("آخر خمس طلبات");
    expect(html(orders.slice(1))).not.toContain("آخر خمس طلبات");
  });

  it("shows a governorate code as its name", () => {
    const html = panel("shipped", {
      order: { order_number: "1", status: "shipped", customer_name: "علي", governorate: "BGD" },
    });
    expect(html).toContain("علي — بغداد");
  });
});

// Round 3, G#7: wrong order-number guesses spend a day's budget per phone and
// per IP, and its 429 says so in Retry-After. "Wait a few minutes" was wrong
// for that one: the shopper is told to try again tomorrow.
describe("too many tries", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("tells a ten-minute bucket from the day's budget by Retry-After", () => {
    expect(classifyLookupFailure(429, "600")).toBe("rate");
    expect(classifyLookupFailure(429, "3600")).toBe("rate");
    expect(classifyLookupFailure(429, "3601")).toBe("rate_day");
    expect(classifyLookupFailure(429, "86400")).toBe("rate_day");
    expect(classifyLookupFailure(429, null)).toBe("rate");
    expect(classifyLookupFailure(429, "soon")).toBe("rate");
    expect(classifyLookupFailure(404, "86400")).toBe("not_found");
  });

  it("says to wait a few minutes for a bucket, and to try again tomorrow for the day's budget", () => {
    expect(lookupErrorText("rate", "ar")).toBe("جرّبت هواية مرات. انتظر كم دقيقة وجرّب مرة ثانية.");
    expect(lookupErrorText("rate_day", "ar")).toBe("جرّبت هواية مرات اليوم. جرّب مرة ثانية باجر.");
    expect(lookupErrorText("rate", "en")).toBe("Too many tries. Wait a few minutes, then try again.");
    expect(lookupErrorText("rate_day", "en")).toBe("Too many tries today. Try again tomorrow.");
  });

  it("reads Retry-After from the lookup's 429", async () => {
    const answer = (wait: string) =>
      vi.fn(async () => new Response(JSON.stringify({ error: "Too many requests" }), { status: 429, headers: { "Retry-After": wait } }));
    const query = { phone: "07701234567", orderNumber: "4260910007" };

    vi.stubGlobal("fetch", answer("43200"));
    expect(await requestLookup("tenant", query)).toEqual({ ok: false, error: "rate_day", waitSeconds: 43200 });

    vi.stubGlobal("fetch", answer("540"));
    expect(await requestLookup("tenant", query)).toEqual({ ok: false, error: "rate", waitSeconds: 540 });
  });
});

describe("nothing found", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("tells a wrong order number from a phone without orders", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    const phone = "07701234567";
    expect(await requestLookup("tenant", { phone, orderNumber: "1" })).toEqual({ ok: false, error: "pair" });
    expect(await requestLookup("tenant", { phone, orderNumber: null })).toEqual({ ok: false, error: "not_found" });
    expect(lookupErrorText("pair", "ar")).toBe("ماكو طلب بهذا الرقم على هذا الموبايل.");
  });
});
