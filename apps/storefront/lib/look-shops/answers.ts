// =====================================================================
// What a preview shop answers when its pages call the store's routes
// =====================================================================
// A merchant trying a look can order, book, follow the order and sign up,
// and sees each page the way a shopper would. Nothing is written anywhere:
// every answer is made here, from the shop's own file or from what the page
// sent. The proxy sends the calls here (proxy, LOOK_SHOP_API).
// =====================================================================

import { z } from "zod";
import {
  BOOKING_DEFAULTS,
  addDays,
  baghdadDate,
  computeRatingSummary,
  slotInstant,
  type BookingStaff,
  type BusyInterval,
} from "@scheniders/shared";
import type { CouponValidation } from "@/app/api/coupon/validate/route";
import type { ReferralValidation } from "@/app/api/referral/validate/route";
import { bookingBodySchema, type Availability, type BookingResult } from "@/lib/booking-server";
import { lookShopById } from "./look-shop";

export interface LookShopCall {
  method: string;
  /** What the page asked for, after /api/: "checkout/orders". */
  path: string;
  /** The parsed JSON body, or null when there is none. */
  body: unknown;
}

/** The answer's JSON, or null for "nothing to say" (204). */
type Answer = object | null;

const STAFF: BookingStaff[] = [
  { id: "5b0e4a3c-6f0f-8d11-8a20-3c1f5e7a9b01", name: "ليلى", service_ids: [] },
  { id: "5b0e4a3c-6f0f-8d11-8a20-3c1f5e7a9b02", name: "زهراء", service_ids: [] },
];

/** A salon with customers: these times of each day ahead are taken. */
const TAKEN: Array<{ staff: number; from: number; minutes: number }> = [
  { staff: 0, from: 11 * 60, minutes: 60 },
  { staff: 1, from: 11 * 60, minutes: 90 },
  { staff: 0, from: 16 * 60 + 30, minutes: 90 },
  { staff: 1, from: 17 * 60, minutes: 60 },
];

function calendar(): Availability {
  const now = Date.now();
  const today = baghdadDate(now);
  const busy = Array.from({ length: BOOKING_DEFAULTS.horizon_days }, (_, day) => addDays(today, day)).flatMap((date) =>
    TAKEN.map(({ staff, from, minutes }): BusyInterval => {
      const start = slotInstant(date, from);
      return { staff_id: STAFF[staff].id, start, end: start + minutes * 60_000 };
    }),
  );
  return { now, staff: STAFF, busy };
}

/** An order number as a real one is written: the source, the day, the count. */
function sampleOrderNumber(): string {
  return `4${baghdadDate(Date.now()).replaceAll("-", "").slice(2)}001`;
}

const orderSchema = z.object({ tenant_id: z.uuid(), shown_total: z.number().optional() });

async function placeOrder({ body }: LookShopCall): Promise<Answer> {
  const order = orderSchema.parse(body);
  const shop = await lookShopById(order.tenant_id);
  return {
    success: true,
    orderNumber: sampleOrderNumber(),
    total: order.shown_total,
    deliveryFee: shop?.tenant.store_config_v2?.commerce?.shipping?.default_rate?.fee_iqd,
  };
}

const lookupSchema = z.object({ order_number: z.string().optional() });

/** One order on its way, so the tracking page shows what a shopper sees. */
function followOrder({ body }: LookShopCall): Answer {
  const { order_number } = lookupSchema.parse(body);
  if (order_number) return { order_number, status: "confirmed", stage: "confirmed", confirmation_sent: false };
  return {
    orders: [
      { order_number: "•••", stage: "shipped", placed_at: new Date().toISOString(), item_count: 2, confirmation_sent: false },
    ],
  };
}

async function book({ body }: LookShopCall): Promise<BookingResult> {
  const asked = bookingBodySchema.parse(body);
  const shop = await lookShopById(asked.tenant_id);
  const items = (shop?.products ?? [])
    .filter((p) => asked.service_ids.includes(p.id))
    .map((p) => ({ product_id: p.id, name: p.name, minutes: p.duration_minutes ?? 0, price: p.price }));
  return {
    success: true,
    booking: {
      id: crypto.randomUUID(),
      date: asked.date,
      start: asked.start,
      minutes: items.reduce((sum, i) => sum + i.minutes, 0),
      staff_name: (STAFF.find((s) => s.id === asked.staff) ?? STAFF[0]).name,
      items,
      total: items.reduce((sum, i) => sum + i.price, 0),
      replayed: false,
    },
  };
}

const questionSchema = z.object({ question: z.string() });

const ANSWERS: Record<string, (call: LookShopCall) => Answer | Promise<Answer>> = {
  // The order form wakes the order route before the shopper needs it.
  "GET checkout/orders": () => null,
  "POST checkout/orders": placeOrder,
  "POST orders/lookup": followOrder,
  "GET my-order": () => ({ order: null, orders: [] }),
  "GET booking": calendar,
  "POST booking": book,
  "POST cart/abandoned": () => ({ success: true }),
  "GET coupon/validate": () => ({ valid: false }) satisfies CouponValidation,
  "DELETE offer-key": () => null,
  "GET referral/validate": () => ({ valid: false, reason: "off" }) satisfies ReferralValidation,
  "POST loyalty/balance": () => ({ balance: 0 }),
  "POST newsletter": () => ({ ok: true }),
  "GET reviews": () => ({ reviews: [], summary: computeRatingSummary([]) }),
  "POST reviews": () => ({ success: true, pending: true }),
  "POST questions": ({ body }) => ({ id: crypto.randomUUID(), text: questionSchema.parse(body).question, has_phone: true }),
  "POST wishes": () => ({ has_phone: true }),
};

/** The status and JSON for one call. A call no page of ours makes is a 404,
 *  and a body no page of ours sends a 400. */
export async function answerLookShopCall(call: LookShopCall): Promise<{ status: number; json: Answer }> {
  const answer = ANSWERS[`${call.method} ${call.path}`];
  if (!answer) return { status: 404, json: { error: "This is a preview shop" } };
  try {
    const json = await answer(call);
    return { status: json === null ? 204 : 200, json };
  } catch (e) {
    if (!(e instanceof z.ZodError)) throw e;
    return { status: 400, json: { error: "Bad request" } };
  }
}
