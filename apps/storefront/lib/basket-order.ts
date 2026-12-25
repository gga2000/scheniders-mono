// =====================================================================
// «اطلبها»: the order a basket the shop's team sent becomes
// =====================================================================
// The team settled what is bought and for how much; the customer adds where
// it goes. So no price or product comes from the request: the basket is read
// and checked again (readBasketLink), and when it is no longer what the
// customer was shown, nothing is placed and they see the new one first.
//
// The order is the one the team would have typed: confirmed, because the
// customer agreed in the chat and again on the page, counted to whoever sent
// the basket, with their notes, source and delivery day.
//
// One basket makes one order, by its key (basketOrderKey). Whoever comes
// after is given that order only when it was made minutes ago and holds what
// they wrote (a lost answer, a second tap); anyone else is told that it was
// ordered, and nothing more.
// =====================================================================

import { after } from "next/server";
import { z } from "zod";
import { governorateLabel, normalizeIraqiMobile, stampCodRisk, toOmsGovernorateCode, type GovernorateCode, type StoreConfigV2 } from "@scheniders/shared";
import { basketCodeSchema, basketMark, basketOrderItems, basketOrderKey } from "@scheniders/shared/basket-link";
import { resolveTenantWhatsapp } from "@scheniders/sections/helpers/whatsapp";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { agreedDay, basketRecipient, readBasketLink } from "./basket-link";
import { markCartRecovered } from "./cart-capture";
import { checkoutIsBot } from "./checkout-bot-check";
import { checkoutRateLimited, countPlacedOrder } from "./checkout-rate-limit";
import { isDraftViewRequest } from "./draft-view";
import { governorateCodeSchema } from "./governorate-code";
import { queueTeamAlert } from "./order-confirmation-queue";
import { DUPLICATE_ORDER_WINDOW_MINUTES, recordStoppedRepeat } from "./order-duplicate-guard";
import { CREDIT_CHANGED_MESSAGE, CREDIT_UNREAD_MESSAGE, creditChanged, readCustomerCredit } from "./customer-credit";
import { currentVisitorKey } from "./price-tests";
import { consumeRateLimit } from "./rate-limit";
import { BILLING_PAUSED_HINT, billingPausedMessage, orderPauseMessage, tenantOrderBlock, type TenantOrderGateRow } from "./tenant-order-gate";
import { isTransientDbError } from "./transient-db-error";

/** What the customer's page sends. Only what they wrote themselves: the rest is the team's. */
export const basketOrderRequestSchema = z
  .object({
    tenant_id: z.string().uuid(),
    code: basketCodeSchema,
    /** basketMark of the basket they were shown. */
    mark: z.string().min(1).max(20),
    customer_name: z.string().trim().min(1).max(200).optional(),
    phone: z.string().trim().min(1).max(32).optional(),
    address_details: z.string().trim().min(1).max(1000).optional(),
    governorate_code: governorateCodeSchema.optional(),
  })
  .refine((body) => (body.address_details === undefined) === (body.governorate_code === undefined), "An address comes with its governorate");
export type BasketOrderRequest = z.infer<typeof basketOrderRequestSchema>;

export type BasketOrderAnswer =
  | {
      kind: "placed";
      order: { id: string; number: string; total: number; deliveryFee: number; credit?: number };
      /** The name, the number and the address are all this browser's own, so it may see them on the order's page. */
      wroteItAll: boolean;
    }
  /** The store has this same order already, placed minutes ago from its own pages. */
  | { kind: "repeat" }
  /** Nothing is placed: the page has something else to show first. */
  | { kind: "stale"; why: "changed" | "ordered" | "ended" }
  | { kind: "refused"; error: string; paused?: true; storeWhatsapp?: string; retryAfterSeconds?: number };

type Svc = ReturnType<typeof createSupabaseServiceClient>;
interface Written {
  name?: string;
  phone?: string;
  address?: string;
  governorate?: GovernorateCode;
}

/** A second tap and a lost answer come within this. */
const JUST_NOW_MS = 10 * 60_000;
/** Tries per basket, so its answers cannot be used to guess a customer's details. */
const TRIES = 20;
const TRIES_WINDOW_SECONDS = 600;
const BUSY = "اكو طلبات هواية بوقت قصير. جرّب مرة ثانية بعد شوية.";

/** What create_storefront_order answers: the order's row, marked when it is not a new one. */
const madeOrderSchema = z.object({
  id: z.string(),
  order_id: z.string(),
  idempotent_replay: z.boolean().optional(),
  duplicate_guard: z.boolean().optional(),
});

const wroteItAll = ({ name, phone, address }: Written) => name !== undefined && phone !== undefined && address !== undefined;

/** Throws when the database did not answer: the page then sends the same order once more, and its key keeps it one order. */
export async function placeBasketOrder(body: BasketOrderRequest, requestHeaders: Headers): Promise<BasketOrderAnswer> {
  const { tenant_id: tenantId, code } = body;
  const writtenPhone = body.phone === undefined ? undefined : normalizeIraqiMobile(body.phone);
  if (writtenPhone === null) return { kind: "refused", error: "رقم الموبايل مو صحيح." };
  const written: Written = { name: body.customer_name, phone: writtenPhone, address: body.address_details, governorate: body.governorate_code };

  const svc = createSupabaseServiceClient();
  const [tenantRead, link, isBot, tries] = await Promise.all([
    svc.from("tenants").select("id, status, is_prospect, restrictions, store_config, store_config_v2").eq("id", tenantId).maybeSingle(),
    readBasketLink(tenantId, code),
    checkoutIsBot(tenantId),
    consumeRateLimit(`basket-order:${tenantId}:${code}`, TRIES, TRIES_WINDOW_SECONDS, "fail-open"),
  ]);
  if (tenantRead.error) throw new Error(`Basket order's store read failed: ${tenantRead.error.message}`);
  if (!tries.allowed) return { kind: "refused", error: BUSY, retryAfterSeconds: tries.retryAfterSeconds };
  // The generated types know the settings only as JSON.
  const tenant = tenantRead.data as unknown as
    | (TenantOrderGateRow & { store_config: { contact?: { whatsapp_number?: string | null } } | null; store_config_v2: StoreConfigV2 | null })
    | null;
  if (!tenant || !link) return { kind: "stale", why: "ended" };
  if (link.state === "ordered") return orderJustMade(svc, tenantId, link.orderId, written);

  const storeNumber = resolveTenantWhatsapp(tenant)?.trim();
  const paused = { paused: true, ...(storeNumber ? { storeWhatsapp: storeNumber } : {}) } as const;
  const blocked = tenantOrderBlock(tenant);
  if (blocked) return { kind: "refused", error: blocked, ...(orderPauseMessage(tenant) === null ? {} : paused) };
  if (link.state === "ended") return { kind: "stale", why: "ended" };
  if (isBot) return { kind: "refused", error: "ما كدرنا ندز طلبك. حدّث الصفحة وجرّب مرة ثانية." };

  const { basket, checked } = link;
  if (link.state === "gone" || body.mark !== basketMark(checked)) return { kind: "stale", why: "changed" };
  const items = basketOrderItems(checked);

  const team = basketRecipient(basket);
  const name = written.name ?? team.name;
  const phone = written.phone ?? team.phone;
  const address = written.address ?? team.address;
  const governorate = written.governorate ?? team.governorate;
  const governorateCode = governorate && toOmsGovernorateCode(governorate);
  if (!name || !phone || !address || !governorate || !governorateCode) {
    return { kind: "refused", error: "معلومات الطلب مو صحيحة. راجعها وجرّب مرة ثانية." };
  }

  const [retryAfterSeconds, riskRead, draftView, visitorKey, waiting] = await Promise.all([
    checkoutRateLimited(requestHeaders, tenantId, phone),
    svc.rpc("cod_risk_signals", { _tenant_id: tenantId, _phone: phone, _address: address }),
    isDraftViewRequest(tenantId),
    currentVisitorKey(),
    // The team saw what waits on a number they typed; on one the customer wrote it comes off by itself, as in the checkout.
    team.phone ? { left: checked.credit } : readCustomerCredit(svc, tenantId, phone),
  ]);
  if (retryAfterSeconds !== null) return { kind: "refused", error: BUSY, retryAfterSeconds };
  // As in the checkout, a failed look at the risk is no signal and never a refused order.
  if (riskRead.error) console.error("[basket-order] cod_risk_signals failed:", riskRead.error);
  const risk = riskRead.error ? null : stampCodRisk(riskRead.data);
  if (waiting === null) return { kind: "refused", error: CREDIT_UNREAD_MESSAGE };
  const goods = checked.goods - checked.discount;
  const credit = Math.min(waiting.left, Math.floor(goods));
  const price = Math.round(goods - credit);

  const { order } = basket;
  const day = agreedDay(basket, Date.now());
  const isTest = order.is_test || draftView;
  // The courier's district was picked for the team's own address, or for the
  // governorate when they had none.
  const sameDistrict = governorate === team.governorate && (written.address === undefined || team.address === null);
  const { data, error } = await svc.rpc(credit > 0 ? "create_storefront_order_with_credit" : "create_storefront_order", {
    _tenant_id: tenantId,
    _paid_product_ids: [...new Set(items.map((item) => item.product_id))],
    _duplicate_window_minutes: DUPLICATE_ORDER_WINDOW_MINUTES,
    _order_data: {
      idempotency_key: basketOrderKey(link.id),
      customer_name: name,
      phone,
      secondary_phone: order.secondary_phone,
      governorate_code: governorateCode,
      city: governorateLabel(governorate, "ar"),
      address_details: address,
      items,
      price,
      delivery_fee: checked.delivery,
      discount_amount: checked.discount + credit,
      ...(credit > 0 ? { credit_iqd: credit } : {}),
      status: "confirmed",
      payment_status: order.payment_status,
      source: order.source,
      notes: order.notes,
      internal_notes: order.internal_notes,
      is_gift: order.is_gift,
      ...(order.delivery_slot ? { delivery_slot: order.delivery_slot } : {}),
      ...(order.prime_district && sameDistrict ? { prime_district: order.prime_district } : {}),
      entered_by: link.sentBy,
      // The order's history: the customer pressed the button, not whoever sent the basket.
      last_status_changed_by_name: "Customer",
      ...(risk ? { risk_metadata: risk.risk_metadata, needs_attention: risk.needs_attention, attention_reasons: risk.attention_reasons } : {}),
      ...(day || isTest ? { on_create: { ...(day ? { scheduled_date: day } : {}), ...(isTest ? { is_test: true } : {}) } } : {}),
    },
  });
  if (error?.hint === BILLING_PAUSED_HINT) return { kind: "refused", error: billingPausedMessage(storeNumber), ...paused };
  // Another order took it first: nothing was placed, and the basket costs more now.
  if (creditChanged(error)) return team.phone ? { kind: "stale", why: "changed" } : { kind: "refused", error: CREDIT_CHANGED_MESSAGE };
  if (error) {
    if (isTransientDbError(error)) throw new Error(`create_storefront_order did not answer: ${error.message}`);
    console.error("[basket-order] create_storefront_order failed:", error);
    return { kind: "refused", error: "ما كدرنا نسجّل طلبك. جرّب مرة ثانية." };
  }

  const made = madeOrderSchema.parse(Array.isArray(data) ? data[0] : data);
  if (made.duplicate_guard) {
    after(() => recordStoppedRepeat(svc, tenantId, made.id));
    return { kind: "repeat" };
  }
  if (made.idempotent_replay) return orderJustMade(svc, tenantId, made.id, written);

  after(() => countPlacedOrder(tenantId, phone));
  if (!isTest) {
    queueTeamAlert(made.id);
    after(() => markCartRecovered(svc, { tenantId, phone, visitorKey, orderId: made.id }));
  }
  return {
    kind: "placed",
    order: { id: made.id, number: made.order_id, total: price + checked.delivery, deliveryFee: checked.delivery, ...(credit > 0 ? { credit } : {}) },
    wroteItAll: wroteItAll(written),
  };
}

/** The basket's order, for whoever made it a moment ago. */
async function orderJustMade(svc: Svc, tenantId: string, orderId: string | null, written: Written): Promise<BasketOrderAnswer> {
  const taken = { kind: "stale", why: "ordered" } as const;
  if (!orderId) return taken;
  const { data: order, error } = await svc
    .from("orders")
    .select("id, order_id, price, delivery_fee, customer_name, phone, governorate_code, address_details, created_at")
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`Basket's order read failed: ${error.message}`);
  if (!order || Date.now() - Date.parse(order.created_at) > JUST_NOW_MS) return taken;
  const wrote: [string | undefined, string | null][] = [
    [written.name, order.customer_name],
    [written.phone, order.phone],
    [written.address, order.address_details],
    [written.governorate && toOmsGovernorateCode(written.governorate), order.governorate_code],
  ];
  if (wrote.some(([mine, kept]) => mine !== undefined && mine !== kept)) return taken;
  const deliveryFee = Number(order.delivery_fee ?? 0);
  return {
    kind: "placed",
    order: { id: order.id, number: order.order_id, total: Number(order.price) + deliveryFee, deliveryFee },
    wroteItAll: wroteItAll(written),
  };
}
