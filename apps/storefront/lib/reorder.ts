// =====================================================================
// «نفس الطلب مرة ثانية»: the last order, ready to be made again
// =====================================================================
// A phone that placed an order here holds a signed note of it (`placed` in
// order-page-token.ts), so there is no login and no number to type. The
// pieces are what the customer was sent in the end, at today's prices. One
// that ran out is still there, so the page can say so.
//
// Whose order it was comes from the order as well. The phone's own memory
// (customer-memory.ts) is often gone by the time somebody orders again:
// Safari empties what a page stored after a week without a visit, and keeps
// a cookie the server set.
// =====================================================================

import { z } from "zod";
import { stageForReturn, stageForStatus, type CustomerOrderStage } from "@scheniders/shared";
import { resolveGovernorate } from "@scheniders/shared/governorates";
import type { GroupLine } from "@scheniders/shared/group-basket";
import { mergeParts } from "@scheniders/shared/group-parts";
import { addressWithArea, type CustomerDetails } from "@scheniders/sections/helpers/customer-memory";
import { CatalogLookupError, optionalPart } from "./catalog-lookup";
import { linesToday, type LineToday } from "./lines-today";
import { orderPageGrants } from "./order-page";
import { createSupabaseServiceClient } from "./supabase/server";
import type { Tenant } from "./types";

/** `quantity`: how many the last order had of it. */
export type ReorderLine = GroupLine & LineToday;

export interface LastOrder {
  lines: ReorderLine[];
  /** Null when this phone may not read them: the shop's team wrote them, and its link can be passed on. */
  customer: CustomerDetails | null;
}

const COLUMNS =
  "id, status, created_at, is_return, is_replacement, is_gift, items, customer_name, phone, secondary_phone, governorate_code, city, address_details" as const;

/** The customer waits for an order this young, and wants no second one. Longer than any delivery takes, because some shops never mark an order delivered. */
const ON_ITS_WAY_MS = 7 * 24 * 60 * 60 * 1000;
/** It never reached them, or it went back. */
const CAME_TO_NOTHING: ReadonlySet<CustomerOrderStage> = new Set(["cancelled", "returning", "refunded"]);

interface PastOrder {
  id: string;
  status: string;
  created_at: string;
  is_return: boolean | null;
  is_replacement: boolean | null;
  is_gift: boolean | null;
}

/** The last order the customer made for themselves and kept, once it is with them. `sentBack`: ids of orders the shop took back. */
export function orderToRepeat<Order extends PastOrder>(orders: readonly Order[], sentBack: ReadonlySet<string>, nowMs: number): Order | null {
  const [last] = orders
    .filter((o) => !o.is_return && !o.is_replacement && !o.is_gift && o.status !== "pending_checkout" && !CAME_TO_NOTHING.has(stageForStatus(o.status)) && !sentBack.has(o.id))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (!last) return null;
  const waiting = stageForStatus(last.status) !== "delivered" && nowMs - Date.parse(last.created_at) < ON_ITS_WAY_MS;
  return waiting ? null : last;
}

/** One line of orders.items, as far as it can be ordered again. The shop's free gifts have no price, and it adds them itself. */
const itemSchema = z.object({
  product_id: z.guid(),
  variant_id: z.guid().nullish(),
  quantity: z.number().int().min(1),
  price: z.number().positive(),
  name: z.string().catch(""),
  image_url: z.string().nullish().catch(null),
  box_pieces: z.array(z.object({ product_id: z.guid() })).min(1).optional(),
  gift_wrap: z.boolean().optional(),
});

/** Null when this phone placed no order here, the last one is still on its way, or nothing of it is for sale. A failed read leaves it out too: no page is about it. */
export async function lastOrder(tenant: Pick<Tenant, "id" | "store_config_v2">): Promise<LastOrder | null> {
  const placed = (await orderPageGrants(tenant.id)).filter((grant) => grant.placed);
  if (placed.length === 0) return null;
  const levels = new Map(placed.map((grant) => [grant.orderId, grant.level]));
  return optionalPart(readLastOrder(tenant, levels), null);
}

async function readLastOrder(tenant: Pick<Tenant, "id" | "store_config_v2">, levels: ReadonlyMap<string, "full" | "view">): Promise<LastOrder | null> {
  const svc = createSupabaseServiceClient();
  const ids = [...levels.keys()];
  const [orders, returns] = await Promise.all([
    svc.from("orders").select(COLUMNS).in("id", ids).eq("tenant_id", tenant.id).is("deleted_at", null),
    svc.from("orders").select("original_order_id, status").in("original_order_id", ids).eq("tenant_id", tenant.id).eq("is_return", true).is("deleted_at", null),
  ]);
  const failure = orders.error ?? returns.error;
  if (failure) {
    console.error("[reorder] last order read failed:", failure.message);
    throw new CatalogLookupError("last order", failure);
  }
  const sentBack = new Set((returns.data ?? []).flatMap((r) => (r.original_order_id && ["pickup", "refunded"].includes(stageForReturn(r.status)) ? [r.original_order_id] : [])));
  const order = orderToRepeat(orders.data ?? [], sentBack, Date.now());
  if (!order) return null;

  const items = z.array(z.unknown()).catch([]).parse(order.items).flatMap((item) => itemSchema.safeParse(item).data ?? []);
  const bought = mergeParts([
    items.map((item) => ({
      product_id: item.product_id,
      variant_id: item.variant_id ?? null,
      quantity: item.quantity,
      ...(item.box_pieces ? { box_pieces: item.box_pieces.map((piece) => piece.product_id) } : {}),
      ...(item.gift_wrap ? { gift_wrap: true as const } : {}),
    })),
  ]);
  const today = await linesToday(svc, tenant, bought);
  // What the shop deleted since is known by what the order called it.
  const lines = bought.flatMap((line, i): ReorderLine[] => {
    const then = items.find((item) => item.product_id === line.product_id);
    const title = today[i].title || then?.name.trim() || "";
    return title ? [{ ...line, ...today[i], title, image: today[i].image ?? then?.image_url ?? null }] : [];
  });
  if (!lines.some((line) => line.most > 0)) return null;

  return {
    lines,
    customer:
      levels.get(order.id) === "full"
        ? {
            customer_name: order.customer_name.trim(),
            phone: order.phone,
            ...(order.secondary_phone ? { alt_phone: order.secondary_phone } : {}),
            governorate_code: resolveGovernorate(order.governorate_code ?? order.city ?? "")?.code ?? "",
            address_details: addressWithArea(order.address_details ?? "", order.city ?? ""),
          }
        : null,
  };
}
