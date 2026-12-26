import { z } from "zod";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { doorCashAmounts, isPrepaid, maskIraqiMobile, resolveGovernorate, stageForStatus, type DoorCashAmounts, type StoreConfigV2 } from "@scheniders/shared";
import { doorCheckOn, returnWindowDays } from "@scheniders/shared/service-promises";
import { SHOPPER_REQUEST_KINDS } from "@scheniders/shared/order-page";
import {
  ORDER_PAGE_COOKIE,
  addToOrderPageCookie,
  forgetInOrderPageCookie,
  orderPageCookieOptions,
  orderPageSecret,
  readOrderPageCookie,
  signOrderPageToken,
  type NewOrderPageGrant,
  type OrderPageGrant,
} from "@scheniders/shared/order-page-token";
import type { Json } from "@scheniders/supabase";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";
import type { OrderPageData, OrderPageLine, OrderPageOrder, OrderPageRequest } from "@/lib/order-page-view";

// =====================================================================
// The shopper's private order page — reading it
// =====================================================================
// Who may read is decided by the signed grants in the cookie
// (@scheniders/shared/order-page-token), never by anything in the request:
// a tenant id sent by the page only picks among grants this browser holds.
// Every row is read by the grant's own order AND tenant.
// =====================================================================

export type Svc = ReturnType<typeof createSupabaseServiceClient>;

export class OrderPageReadError extends Error {}

/** This browser's grants for one store, latest first. */
export async function orderPageGrants(tenantId: string): Promise<OrderPageGrant[]> {
  const secret = orderPageSecret();
  if (!secret) return [];
  return readOrderPageCookie((await cookies()).get(ORDER_PAGE_COOKIE)?.value, secret).filter((g) => g.tenantId === tenantId);
}

/** Lets this browser open one more order: the cookie goes on `res`. */
export async function grantOrderPage(res: NextResponse, grant: NewOrderPageGrant): Promise<void> {
  const secret = orderPageSecret();
  if (!secret) return;
  const held = (await cookies()).get(ORDER_PAGE_COOKIE)?.value;
  res.cookies.set(ORDER_PAGE_COOKIE, addToOrderPageCookie(held, signOrderPageToken(grant, secret), secret), orderPageCookieOptions);
}

/** This browser opens none of this store's orders any more: the cookie goes on `res`. */
export async function forgetOrderPages(res: NextResponse, tenantId: string): Promise<void> {
  const secret = orderPageSecret();
  const held = (await cookies()).get(ORDER_PAGE_COOKIE)?.value;
  const left = secret ? forgetInOrderPageCookie(held, tenantId, secret) : "";
  res.cookies.set(ORDER_PAGE_COOKIE, left, left ? orderPageCookieOptions : { ...orderPageCookieOptions, maxAge: 0 });
}

const ORDER_COLUMNS =
  "id, tenant_id, order_id, status, items, price, delivery_fee, discount_amount, customer_name, phone, governorate_code, city, address_details, created_at, delivered_at, version, is_return, self_confirmed_at, needs_attention, payment_status, is_gift, payer, is_replacement" as const;

const lineSchema = z.object({
  product_id: z.string(),
  variant_id: z.string().nullish(),
  name: z.string().catch(""),
  variant_name: z.string().nullish(),
  price: z.number(),
  quantity: z.number(),
  image_url: z.string().nullish(),
});

/** What a line bought at its plain price carries. Anything more (an offer, a
 *  gift, a box, a kilo) was priced by a rule this page does not replay. A code
 *  and a "was" price say nothing about how the line was priced: lines the shop
 *  adds by hand or by its assistant carry them. */
const PLAIN_LINE_KEYS = new Set(["product_id", "variant_id", "name", "variant_name", "price", "quantity", "image_url", "tag_color", "sku", "compare_at_price"]);

export interface StoredLine {
  raw: Record<string, Json | undefined>;
  line: z.infer<typeof lineSchema>;
  /** Place in orders.items. */
  index: number;
  plain: boolean;
}

export interface StoredOrder {
  id: string;
  tenantId: string;
  number: string;
  status: string;
  items: Json[];
  lines: StoredLine[];
  price: number;
  deliveryFee: number;
  discount: number;
  customerName: string | null;
  phone: string;
  governorate: string | null;
  city: string;
  address: string;
  createdAt: string;
  deliveredAt: string | null;
  version: number;
  selfConfirmedAt: string | null;
  /** Cash at the door, by the rule the courier is told by. */
  cash: DoorCashAmounts;
  /** The money is already with the shop. */
  paid: boolean;
  isGift: boolean;
  isReplacement: boolean;
  /** Not packed, printed or handed over yet (shopper_order_editable). */
  editable: boolean;
}

export async function loadStoredOrder(svc: Svc, grant: Pick<OrderPageGrant, "orderId" | "tenantId">): Promise<StoredOrder | null> {
  const [orderRead, editableRead] = await Promise.all([
    svc
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("id", grant.orderId)
      .eq("tenant_id", grant.tenantId)
      .is("deleted_at", null)
      .maybeSingle(),
    svc.rpc("shopper_order_editable", { _order_id: grant.orderId, _tenant_id: grant.tenantId }),
  ]);
  if (orderRead.error) throw new OrderPageReadError(`order read failed: ${orderRead.error.message}`);
  if (editableRead.error) throw new OrderPageReadError(`editable read failed: ${editableRead.error.message}`);
  const o = orderRead.data;
  if (!o || o.is_return || o.status === "pending_checkout") return null;
  const items: Json[] = Array.isArray(o.items) ? o.items : [];
  return {
    id: o.id,
    tenantId: grant.tenantId,
    number: String(o.order_id ?? ""),
    status: o.status,
    items,
    lines: items.flatMap((item, index) => {
      const parsed = lineSchema.safeParse(item);
      if (!parsed.success || typeof item !== "object" || item === null || Array.isArray(item)) return [];
      return [{ raw: item, line: parsed.data, index, plain: parsed.data.price > 0 && Object.keys(item).every((k) => PLAIN_LINE_KEYS.has(k)) }];
    }),
    price: Number(o.price) || 0,
    deliveryFee: Number(o.delivery_fee) || 0,
    discount: Number(o.discount_amount) || 0,
    customerName: o.customer_name?.trim() || null,
    phone: o.phone,
    governorate: o.governorate_code,
    city: o.city ?? "",
    address: o.address_details ?? "",
    createdAt: o.created_at,
    deliveredAt: o.delivered_at,
    version: o.version,
    selfConfirmedAt: o.self_confirmed_at,
    cash: doorCashAmounts(o),
    paid: isPrepaid(o.payment_status),
    isGift: o.is_gift === true,
    isReplacement: o.is_replacement === true,
    editable: editableRead.data === true,
  };
}

/** Days after delivery an exchange may still be asked for. The shop's own
 *  return window when it set one; a week otherwise, since asking promises
 *  nothing and the shop answers each one. */
const DEFAULT_EXCHANGE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export function orderAbilities(order: StoredOrder, level: OrderPageGrant["level"], exchangeDays: number, nowMs: number): OrderPageOrder["can"] {
  if (level !== "full") return { confirm: false, edit: false, pieces: false, phone: false, cancel: null, not_home: false, exchange: false, problem: false };
  const open = order.editable && order.status !== "confirmed";
  const delivered = order.status === "delivered" || order.status === "completed";
  const since = nowMs - Date.parse(order.deliveredAt ?? order.createdAt);
  return {
    confirm: open && order.selfConfirmedAt === null,
    edit: order.editable,
    // Paid already: the courier collects nothing, so a dearer piece added here
    // would never be paid for.
    pieces: order.editable && !order.paid,
    phone: open,
    cancel: open ? "now" : order.editable ? "ask" : null,
    not_home: order.status === "in_transit",
    exchange: delivered && since <= exchangeDays * DAY_MS && order.lines.some((l) => l.line.price > 0),
    problem: delivered || order.status === "in_transit",
  };
}

/** What the price holds beyond the lines and the discount: the old piece's
 *  worth on a replacement, or a price the shop set by hand. */
function adjustment(order: StoredOrder): number {
  return order.price - (order.lines.reduce((sum, l) => sum + l.line.price * l.line.quantity, 0) - order.discount);
}

function toLine(stored: StoredLine): OrderPageLine {
  const { line, index } = stored;
  return {
    index,
    product_id: line.product_id,
    variant_id: line.variant_id ?? null,
    name: line.name,
    variant_name: line.variant_name ?? null,
    image_url: line.image_url ?? null,
    price: line.price,
    quantity: line.quantity,
    can_swap: stored.plain && Boolean(line.variant_id),
  };
}

const requestRowSchema = z.object({
  order_id: z.string(),
  kind: z.enum(SHOPPER_REQUEST_KINDS),
  status: z.enum(["open", "done", "declined"]),
  reply: z.string().nullable(),
  created_at: z.string(),
});

async function loadRequests(svc: Svc, tenantId: string, orderIds: string[]): Promise<Map<string, OrderPageRequest[]>> {
  const { data, error } = await svc
    .from("order_shopper_requests")
    .select("order_id, kind, status, reply, created_at")
    .eq("tenant_id", tenantId)
    .in("order_id", orderIds)
    .order("created_at", { ascending: false });
  if (error) throw new OrderPageReadError(`request read failed: ${error.message}`);
  const out = new Map<string, OrderPageRequest[]>();
  for (const row of z.array(requestRowSchema).parse(data ?? [])) {
    const { order_id, ...request } = row;
    out.set(order_id, [...(out.get(order_id) ?? []), request]);
  }
  return out;
}

const settingsSchema = z.object({ after_sale: z.object({ default_fee_kept: z.number().int().min(0) }).partial().optional() }).loose();

export interface OrderPageStore {
  commerce: NonNullable<StoreConfigV2["commerce"]> | null;
  exchangeDays: number;
  exchangeFee: number | null;
}

export async function loadOrderPageStore(svc: Svc, tenantId: string): Promise<OrderPageStore | null> {
  const { data, error } = await svc.from("tenants").select("status, store_config_v2, settings").eq("id", tenantId).maybeSingle();
  if (error) throw new OrderPageReadError(`tenant read failed: ${error.message}`);
  if (!data || data.status === "cancelled") return null;
  const commerce = (data.store_config_v2 as StoreConfigV2 | null)?.commerce ?? null;
  const settings = settingsSchema.safeParse(data.settings ?? {});
  return {
    commerce,
    exchangeDays: returnWindowDays(commerce) ?? DEFAULT_EXCHANGE_DAYS,
    exchangeFee: (settings.success && settings.data.after_sale?.default_fee_kept) || null,
  };
}

/** Everything the page shows: this browser's orders at this store. */
export async function loadOrderPage(svc: Svc, tenantId: string, grants: readonly OrderPageGrant[]): Promise<OrderPageData | null> {
  if (grants.length === 0) return null;
  const [store, stored, requests] = await Promise.all([
    loadOrderPageStore(svc, tenantId),
    Promise.all(grants.map((g) => loadStoredOrder(svc, g))),
    loadRequests(svc, tenantId, grants.map((g) => g.orderId)),
  ]);
  if (!store) return null;
  const nowMs = Date.now();
  const orders = stored.flatMap((order, i): OrderPageOrder[] => {
    const grant = grants[i];
    if (!order || !grant) return [];
    const full = grant.level === "full";
    // The number and phone of a gift can reach the one receiving it.
    const priced = full || !order.isGift;
    return [
      {
        id: order.id,
        number: order.number,
        level: grant.level,
        stage: stageForStatus(order.status),
        placed_at: order.createdAt,
        customer_name: full ? order.customerName : null,
        phone: full ? order.phone : (maskIraqiMobile(order.phone) ?? ""),
        address: full
          ? { governorate: order.governorate ? (resolveGovernorate(order.governorate)?.code ?? "") : "", city: order.city, details: order.address }
          : null,
        is_gift: order.isGift,
        is_replacement: order.isReplacement,
        paid: order.paid,
        lines: order.lines.map(toLine).map((l) => (priced ? l : { ...l, price: 0 })),
        money: priced
          ? {
              delivery_fee: order.deliveryFee,
              discount: order.discount,
              adjustment: adjustment(order),
              total: order.price + order.deliveryFee,
              collect: order.cash.collect,
              pay: order.cash.pay,
            }
          : null,
        self_confirmed_at: order.selfConfirmedAt,
        can: orderAbilities(order, grant.level, store.exchangeDays, nowMs),
        requests: full ? (requests.get(order.id) ?? []) : [],
      },
    ];
  });
  if (orders.length === 0) return null;
  return {
    orders,
    door: { open_before_paying: doorCheckOn(store.commerce), exchange_days: returnWindowDays(store.commerce) },
    exchange_fee: store.exchangeFee,
  };
}

/** The order on the road for the bar on top of the store, or null. `collect`
 *  is what this shopper pays at the door: null when that is nothing, or when
 *  the parcel is a gift someone else opens the door to. */
export async function orderOnTheRoad(svc: Svc, tenantId: string, grants: readonly OrderPageGrant[]): Promise<{ number: string; collect: number | null } | null> {
  if (grants.length === 0) return null;
  const { data, error } = await svc
    .from("orders")
    .select("order_id, price, delivery_fee, payment_status, is_gift, payer, is_return, is_replacement")
    .eq("tenant_id", tenantId)
    .in("id", grants.map((g) => g.orderId))
    .eq("status", "in_transit")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new OrderPageReadError(`road read failed: ${error.message}`);
  return data ? { number: String(data.order_id ?? ""), collect: data.is_gift ? null : doorCashAmounts(data).collect || null } : null;
}
