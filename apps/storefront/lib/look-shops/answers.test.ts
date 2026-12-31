/** What a preview shop answers when its pages order, book, search or sign up. */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findEntries, type SearchEntry } from "@scheniders/sections/helpers/live-search";
import { bookingSettings, slotsForDay, addDays, baghdadDate } from "@scheniders/shared";
import type { Availability } from "@/lib/booking-server";
import { answerLookShopCall } from "./answers";
import { lookShopBySlug, type LookShop } from "./look-shop";

async function shopAt(slug: string): Promise<LookShop> {
  const found = await lookShopBySlug(slug);
  if (!found) throw new Error(`no preview shop at ${slug}`);
  return found;
}

const volt = await shopAt("preview-t2-volt");
const salon = await shopAt("preview-booking");

function call(shop: LookShop, method: string, address: string, body: unknown = null) {
  const { pathname, searchParams } = new URL(address, "https://preview.example/");
  return answerLookShopCall({ shop, method, path: pathname.slice(1), query: searchParams, body });
}

describe("a pretend order", () => {
  it("is confirmed at the total the form showed, with the shop's delivery fee", () => {
    const { status, json } = call(volt, "POST", "checkout/orders", { tenant_id: volt.tenant.id, shown_total: 60_000, items: [] });
    expect(status).toBe(200);
    expect(json).toEqual({ success: true, orderNumber: expect.stringMatching(/^4\d{6}001$/), total: 60_000, deliveryFee: 5_000 });
  });

  it("can be followed, by its number and by a phone", () => {
    expect(call(volt, "POST", "orders/lookup", { order_number: "4261225001" }).json).toMatchObject({ order_number: "4261225001", stage: "confirmed" });
    expect(call(volt, "POST", "orders/lookup", { phone: "7701234567" }).json).toMatchObject({ orders: [{ stage: "shipped" }] });
  });

  it("refuses a body no page of ours sends", () => {
    expect(call(volt, "POST", "checkout/orders").status).toBe(400);
  });
});

describe("a pretend booking", () => {
  it("shows a salon with customers: some times taken, most of them free", () => {
    const settings = bookingSettings(salon.tenant.store_config_v2?.commerce?.booking);
    if (!settings) throw new Error("the preview salon has no hours");
    const { now, staff, busy } = call(salon, "GET", "booking").json as Availability;
    const serviceIds = [salon.products[0].id];
    const slotsOn = (day: string) => slotsForDay({ settings, staff, serviceIds, minutes: 30, choice: "any", busy, nowMs: now }, day);
    const nextOpenDay = [1, 2].map((n) => addDays(baghdadDate(now), n)).find((d) => slotsOn(d).length > 0);
    if (!nextOpenDay) throw new Error("no open day");
    const slots = slotsOn(nextOpenDay);
    expect(slots.some((s) => !s.free)).toBe(true);
    expect(slots.filter((s) => s.free).length).toBeGreaterThan(slots.length / 2);
  });

  it("answers with the services, their time and price", () => {
    const [service] = salon.products;
    const { json } = call(salon, "POST", "booking", {
      tenant_id: salon.tenant.id,
      service_ids: [service.id],
      staff: "any",
      date: "2026-12-27",
      start: 600,
      customer_name: "زينب",
      phone: "7701234567",
    });
    expect(json).toMatchObject({ success: true, booking: { minutes: 30, total: service.price, items: [{ product_id: service.id }] } });
  });
});

describe("the menu's search box", () => {
  it("finds the shop's own goods while the visitor types", () => {
    const { json } = call(volt, "GET", "search?lang=ar");
    const { entries } = json as { entries: SearchEntry[] };
    expect(entries).toHaveLength(volt.products.length);
    const [first] = volt.products;
    expect(findEntries(entries, first.name)[0]).toMatchObject({ id: first.id, href: `/products/${first.slug}`, price: first.price });
  });
});

describe("anything else a page asks", () => {
  it("gives no code, no points and no reviews", () => {
    expect(call(volt, "GET", "coupon/validate").json).toEqual({ valid: false });
    expect(call(volt, "POST", "loyalty/balance").json).toEqual({ balance: 0 });
    expect(call(volt, "GET", "reviews").json).toMatchObject({ reviews: [] });
  });

  it("knows no other call", () => {
    expect(call(volt, "POST", "cron/anything").status).toBe(404);
  });
});

/** Calls that no page of a preview shop makes, each with why. */
const NEVER_MADE: Record<string, string> = {
  blocks: "a count, and a page of a preview shop is quiet",
  events: "a count",
  "exp-event": "a count",
  "meta-event": "a count",
  speed: "a count",
  "orders/address": "the page behind a link the shop sends its customer",
  "basket/opened": "the page behind a link the shop sends",
  "basket/order": "the page behind a link the shop sends",
  "group-basket": "switched off in a preview shop (look-shop.ts)",
  "group-basket/order": "switched off in a preview shop (look-shop.ts)",
  "piece-check": "the page behind a sticker's code",
  "price-list/open": "the page behind a link the shop sends",
  "shop-link": "the page behind a link a wholesaler sends to one shop",
  credit: "only for a browser that opened a shop's credit link",
  "my-order/products": "the order's own page, and a pretend order has none",
  "referral/code": "asks with the proof of a real order",
  "checkout/orders/*": "asks with the proof of a real order",
};

describe("every call the store's pages make", () => {
  const root = join(__dirname, "../../../..");
  const called = new Set<string>();
  for (const dir of ["packages/sections/src", "apps/storefront/components"]) {
    for (const file of readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(file) || /\.test\./.test(file)) continue;
      const source = readFileSync(join(root, dir, file), "utf8");
      for (const [, path, more] of source.matchAll(/["'`]\/api\/([a-z-]+(?:\/[a-z-]+)*)(\/\$\{)?/g)) called.add(more ? `${path}/*` : path);
    }
  }
  const isAnswered = (path: string) => ["GET", "POST", "DELETE"].some((method) => call(volt, method, path).status !== 404);

  it.each([...called].sort())("/api/%s has its answer in a preview shop, or is never made there", (path) => {
    // A new route? Answer it in answers.ts from the preview shop's own goods, or say above why its pages never ask.
    expect(isAnswered(path)).toBe(!(path in NEVER_MADE));
  });

  it("the list of calls never made names only calls that exist", () => {
    expect(Object.keys(NEVER_MADE).filter((path) => !called.has(path))).toEqual([]);
  });
});
