/** What a preview shop answers when its pages order, book or sign up. */

import { describe, expect, it } from "vitest";
import { bookingSettings, slotsForDay, addDays, baghdadDate } from "@scheniders/shared";
import type { Availability } from "@/lib/booking-server";
import { answerLookShopCall } from "./answers";
import { lookShopBySlug, type LookShop } from "./look-shop";

const call = (method: string, path: string, body: unknown = null) => answerLookShopCall({ method, path, body });

async function shop(slug: string): Promise<LookShop> {
  const found = await lookShopBySlug(slug);
  if (!found) throw new Error(`no preview shop at ${slug}`);
  return found;
}

describe("a pretend order", () => {
  it("is confirmed at the total the form showed, with the shop's delivery fee", async () => {
    const { tenant } = await shop("preview-t2-volt");
    const { status, json } = await call("POST", "checkout/orders", { tenant_id: tenant.id, shown_total: 60_000, items: [] });
    expect(status).toBe(200);
    expect(json).toEqual({ success: true, orderNumber: expect.stringMatching(/^4\d{6}001$/), total: 60_000, deliveryFee: 5_000 });
  });

  it("can be followed, by its number and by a phone", async () => {
    expect((await call("POST", "orders/lookup", { order_number: "4261225001" })).json).toMatchObject({ order_number: "4261225001", stage: "confirmed" });
    expect((await call("POST", "orders/lookup", { phone: "7701234567" })).json).toMatchObject({ orders: [{ stage: "shipped" }] });
  });

  it("refuses a body no page of ours sends", async () => {
    expect((await call("POST", "checkout/orders", { tenant_id: "x" })).status).toBe(400);
  });
});

describe("a pretend booking", () => {
  it("shows a salon with customers: some times taken, most of them free", async () => {
    const { tenant, products } = await shop("preview-booking");
    const settings = bookingSettings(tenant.store_config_v2?.commerce?.booking);
    if (!settings) throw new Error("the preview salon has no hours");
    const { now, staff, busy } = (await call("GET", "booking")).json as Availability;
    const nextOpenDay = [1, 2].map((n) => addDays(baghdadDate(now), n)).find((d) => slotsForDay({ settings, staff, serviceIds: [products[0].id], minutes: 30, choice: "any", busy, nowMs: now }, d).length > 0);
    if (!nextOpenDay) throw new Error("no open day");
    const slots = slotsForDay({ settings, staff, serviceIds: [products[0].id], minutes: 30, choice: "any", busy, nowMs: now }, nextOpenDay);
    expect(slots.some((s) => !s.free)).toBe(true);
    expect(slots.filter((s) => s.free).length).toBeGreaterThan(slots.length / 2);
  });

  it("answers with the services, their time and price", async () => {
    const { tenant, products } = await shop("preview-booking");
    const { json } = await call("POST", "booking", {
      tenant_id: tenant.id,
      service_ids: [products[0].id],
      staff: "any",
      date: "2026-12-27",
      start: 600,
      customer_name: "زينب",
      phone: "7701234567",
    });
    expect(json).toMatchObject({ success: true, booking: { minutes: 30, total: products[0].price, items: [{ product_id: products[0].id }] } });
  });
});

describe("anything else a page asks", () => {
  it("gives no code, no points and no reviews", async () => {
    expect((await call("GET", "coupon/validate")).json).toEqual({ valid: false });
    expect((await call("POST", "loyalty/balance")).json).toEqual({ balance: 0 });
    expect((await call("GET", "reviews")).json).toMatchObject({ reviews: [] });
  });

  it("knows no other call", async () => {
    expect((await call("POST", "cron/anything")).status).toBe(404);
  });
});
