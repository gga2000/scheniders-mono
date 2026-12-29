import { z } from "zod";
import { IRAQ_GOVERNORATES, governorateLabel, normalizeIraqiMobile, resolveGovernorate, stampCodRisk, toOmsGovernorateCode } from "@scheniders/shared";
import {
  SHOPPER_CANCEL_CODES,
  SHOPPER_CANCEL_REASONS,
  EXCHANGE_REASONS,
} from "@scheniders/shared/order-page";
import { notHomeDetailsSchema, problemDetailsSchema, type ShopperRequest } from "@scheniders/shared/order-page-schemas";
import type { OrderPageGrant } from "@scheniders/shared/order-page-token";
import { addressWithArea } from "@scheniders/sections/helpers/customer-memory";
import type { Json } from "@scheniders/supabase";
import { loadShopProducts, pickShopLine } from "@/lib/order-page-catalogue";
import { loadOrderPageStore, loadStoredOrder, orderAbilities, OrderPageReadError, type StoredLine, type StoredOrder, type Svc } from "@/lib/order-page";
import { repriceOrder, type MoneyLine } from "@/lib/order-page-pricing";
import type { OrderPageError } from "@/lib/order-page-view";

// =====================================================================
// The shopper's private order page — what it may change
// =====================================================================
// The page says WHAT; the server works out every name and price from the
// store's own rows. WHEN is decided twice: here for a clear answer, and again
// inside the database function that writes, in the same statement
// (20261225071854_shopper_order_page.sql).
// =====================================================================

const governorates = IRAQ_GOVERNORATES.map((g) => g.code) as [string, ...string[]];

export const orderPageActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm") }),
  z.object({
    action: z.literal("address"),
    governorate: z.enum(governorates),
    details: z.string().trim().min(3).max(500),
    /** The area, from a page opened before the address was one box. */
    city: z.string().trim().max(120).optional(),
  }),
  z.object({ action: z.literal("phone"), phone: z.string().min(1).max(20) }),
  z.object({ action: z.literal("swap"), line: z.number().int().min(0), variant_id: z.string().uuid() }),
  z.object({ action: z.literal("add"), product_id: z.string().uuid(), variant_id: z.string().uuid().nullable() }),
  z.object({ action: z.literal("cancel"), reason: z.enum(SHOPPER_CANCEL_CODES) }),
  z.object({ action: z.literal("not_home"), details: notHomeDetailsSchema }),
  z.object({
    action: z.literal("exchange"),
    line: z.number().int().min(0),
    reason: z.enum(EXCHANGE_REASONS),
    note: z.string().trim().max(300).optional(),
    want_product_id: z.string().uuid(),
    want_variant_id: z.string().uuid().nullable(),
  }),
  z.object({ action: z.literal("problem"), details: problemDetailsSchema }),
]);
export type OrderPageAction = z.infer<typeof orderPageActionSchema>;

export type ActionOutcome = { ok: true } | { ok: false; error: OrderPageError };
const DONE: ActionOutcome = { ok: true };
const fail = (error: OrderPageError): ActionOutcome => ({ ok: false, error });

/** An order never grows past what one parcel and one label can hold. */
const MAX_LINES = 20;
const MAX_DAYS_AHEAD = 14;

const money = (order: StoredOrder, lines: readonly StoredLine[]) => ({
  lines: lines.map((l): MoneyLine => l.line),
  price: order.price,
  deliveryFee: order.deliveryFee,
  governorate: order.governorate,
});

async function edit(svc: Svc, order: StoredOrder, patch: Record<string, Json>): Promise<ActionOutcome> {
  const { data, error } = await svc.rpc("shopper_edit_order", {
    _order_id: order.id,
    _tenant_id: order.tenantId,
    _version: order.version,
    _patch: patch,
  });
  if (error) throw new OrderPageReadError(`edit failed: ${error.message}`);
  return data === null ? fail("changed") : DONE;
}

async function request(svc: Svc, order: StoredOrder, ask: ShopperRequest): Promise<ActionOutcome> {
  const { data, error } = await svc.rpc("shopper_send_request", {
    _order_id: order.id,
    _tenant_id: order.tenantId,
    _kind: ask.kind,
    _details: ask.details,
  });
  if (error) throw new OrderPageReadError(`request failed: ${error.message}`);
  if (data === "sent") return DONE;
  return fail(data === "limit" ? "limit" : "closed");
}

/** Whether a day is one a courier could still be told: from tomorrow, two
 *  weeks ahead at most, by the calendar in Baghdad (UTC+3, no summer time). */
function deliverableDay(day: string, nowMs: number): boolean {
  const today = new Date(nowMs + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const last = new Date(nowMs + (3 + MAX_DAYS_AHEAD * 24) * 60 * 60 * 1000).toISOString().slice(0, 10);
  return !Number.isNaN(Date.parse(day)) && day > today && day <= last;
}

export async function runOrderPageAction(svc: Svc, grant: OrderPageGrant, input: OrderPageAction, nowMs: number = Date.now()): Promise<ActionOutcome> {
  if (grant.level !== "full") return fail("gone");
  const [order, store] = await Promise.all([loadStoredOrder(svc, grant), loadOrderPageStore(svc, grant.tenantId)]);
  if (!order || !store) return fail("gone");
  const can = orderAbilities(order, grant.level, store.exchangeDays, nowMs);
  const shipping = store.commerce?.shipping;

  switch (input.action) {
    case "confirm": {
      if (order.selfConfirmedAt !== null) return DONE;
      if (!can.confirm) return fail("closed");
      const { data, error } = await svc.rpc("shopper_confirm_order", { _order_id: order.id, _tenant_id: order.tenantId });
      if (error) throw new OrderPageReadError(`confirm failed: ${error.message}`);
      return data === null ? fail("closed") : DONE;
    }

    case "address": {
      if (!can.edit) return fail("closed");
      const code = resolveGovernorate(input.governorate)?.code;
      const stored = toOmsGovernorateCode(input.governorate);
      if (!code || !stored) return fail("invalid");
      const next = repriceOrder(money(order, order.lines), { governorate: code }, shipping);
      return edit(svc, order, {
        governorate_code: stored,
        // The governorate's Arabic name, as in every order.
        city: governorateLabel(code, "ar"),
        address_details: addressWithArea(input.details, input.city ?? ""),
        ...(next.deliveryFee !== order.deliveryFee ? { delivery_fee: next.deliveryFee } : {}),
      });
    }

    case "phone": {
      if (!can.phone) return fail("closed");
      const phone = normalizeIraqiMobile(input.phone);
      if (!phone) return fail("phone");
      if (phone === normalizeIraqiMobile(order.phone)) return DONE;
      // A new number gets the same look a new order gets: what this shop knows
      // about it goes on the order, and a flag already there never comes off.
      const { data, error } = await svc.rpc("cod_risk_signals", { _tenant_id: order.tenantId, _phone: phone, _address: order.address });
      if (error) throw new OrderPageReadError(`risk read failed: ${error.message}`);
      return edit(svc, order, { phone, ...(stampCodRisk(data) ?? {}) });
    }

    case "swap": {
      if (!can.pieces) return fail("closed");
      const target = order.lines.find((l) => l.index === input.line);
      if (!target?.plain || !target.line.variant_id) return fail("invalid");
      const products = await loadShopProducts(svc, order.tenantId, target.line.product_id);
      const picked = pickShopLine(products, target.line.product_id, input.variant_id);
      if (!picked?.variant) return fail("sold_out");
      const was = products[0]?.variants.find((v) => v.id === target.line.variant_id);
      // Paid today's price for the old size: pays today's price for the new
      // one. Paid another price (a deal that ended): keeps it, as long as the
      // two sizes cost the same.
      const price = was && was.price === target.line.price ? picked.price : was?.price === picked.price ? target.line.price : picked.price;
      const line: StoredLine["line"] = { ...target.line, price };
      // The code and the "was" price belong to the size that goes back.
      const raw: StoredLine["raw"] = {
        ...target.raw,
        sku: picked.variant.sku ?? undefined,
        compare_at_price: undefined,
        variant_id: picked.variant.id,
        variant_name: picked.variant.name,
        price,
        ...(picked.variant.image_url ? { image_url: picked.variant.image_url } : {}),
      };
      const lines = order.lines.map((l) => (l === target ? { ...l, line } : l));
      const next = repriceOrder(money(order, order.lines), { lines: money(order, lines).lines }, shipping);
      return edit(svc, order, {
        items: order.items.map((item, i) => (i === target.index ? raw : item)),
        price: next.price,
        delivery_fee: next.deliveryFee,
      });
    }

    case "add": {
      if (!can.pieces) return fail("closed");
      const picked = pickShopLine(await loadShopProducts(svc, order.tenantId, input.product_id), input.product_id, input.variant_id);
      if (!picked) return fail("sold_out");
      const same = order.lines.find(
        (l) => l.plain && l.line.product_id === input.product_id && (l.line.variant_id ?? null) === input.variant_id && l.line.price === picked.price,
      );
      if (!same && order.items.length >= MAX_LINES) return fail("limit");
      const image = picked.variant?.image_url ?? picked.product.image_url;
      const items: Json[] = same
        ? order.items.map((item, i) => (i === same.index ? { ...same.raw, quantity: same.line.quantity + 1 } : item))
        : [
            ...order.items,
            {
              product_id: picked.product.id,
              variant_id: picked.variant?.id ?? null,
              name: picked.product.opsName,
              variant_name: picked.variant?.name ?? null,
              price: picked.price,
              quantity: 1,
              ...(image ? { image_url: image } : {}),
              ...(picked.product.tag_color ? { tag_color: picked.product.tag_color } : {}),
            },
          ];
      const before = money(order, order.lines);
      const next = repriceOrder(before, { lines: [...before.lines, { price: picked.price, quantity: 1 }] }, shipping);
      return edit(svc, order, { items, price: next.price, delivery_fee: next.deliveryFee });
    }

    case "cancel": {
      if (can.cancel === "ask") return request(svc, order, { kind: "cancel", details: { reason: input.reason } });
      const reason = SHOPPER_CANCEL_REASONS.find((r) => r.code === input.reason);
      if (can.cancel !== "now" || !reason) return fail("closed");
      const { data, error } = await svc.rpc("shopper_cancel_order", { _order_id: order.id, _tenant_id: order.tenantId, _reason: reason.label });
      if (error) throw new OrderPageReadError(`cancel failed: ${error.message}`);
      return data ? DONE : fail("changed");
    }

    case "not_home": {
      if (!can.not_home) return fail("closed");
      if (input.details.choice === "other_day" && !deliverableDay(input.details.day, nowMs)) return fail("invalid");
      if (input.details.choice !== "other_person") return request(svc, order, { kind: "not_home", details: input.details });
      const phone = normalizeIraqiMobile(input.details.phone);
      if (!phone) return fail("phone");
      return request(svc, order, { kind: "not_home", details: { ...input.details, phone } });
    }

    case "exchange": {
      if (!can.exchange) return fail("closed");
      const back = order.lines.find((l) => l.index === input.line)?.line;
      if (!back || back.price <= 0) return fail("invalid");
      const want = pickShopLine(await loadShopProducts(svc, order.tenantId, input.want_product_id), input.want_product_id, input.want_variant_id);
      if (!want) return fail("sold_out");
      return request(svc, order, {
        kind: "exchange",
        details: {
          reason: input.reason,
          ...(input.note ? { note: input.note } : {}),
          back: { product_id: back.product_id, variant_id: back.variant_id ?? null, name: back.name, variant_name: back.variant_name ?? null, price: back.price },
          want: {
            product_id: want.product.id,
            variant_id: want.variant?.id ?? null,
            name: want.product.opsName,
            variant_name: want.variant?.name ?? null,
            price: want.price,
          },
        },
      });
    }

    case "problem":
      return can.problem ? request(svc, order, { kind: "problem", details: input.details }) : fail("closed");
  }
}
