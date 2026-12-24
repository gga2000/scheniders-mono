import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Order } from "@/types/order";
import { refundHistory, type AfterSaleChild, type BackLine } from "@/lib/refunds/refund-history";
import { refundableLines, type RefundableLine } from "@/lib/refunds/refund-math";

/** A refund order still on its way: no second refund until it settles. */
const SETTLED_REFUND_STATUSES = new Set(["refund_delivered", "refund_failed", "rejected", "cancelled"]);

const afterSaleSettingsSchema = z
    .object({ after_sale: z.object({ default_fee_kept: z.int().min(0) }).partial().optional() })
    .loose();

/** Why a swapped piece cannot be refunded or swapped again. */
export type AfterSaleBlock =
    /** Swapped before the lines of a swap were kept: what was paid for it is not known. */
    | "old-swap"
    /** Part of the swap was split off, and its share of the price went with it. */
    | "split-swap";

/** Where the money of a swapped piece came from; together they are all the customer paid. */
export interface SwapMoney {
    /** Paid for the pieces the swap took back. */
    first: number;
    /** Paid at the swap; below zero when the courier handed money back. */
    difference: number;
}

export interface AfterSaleState {
    lines: RefundableLine[];
    /** All the customer paid for this order's pieces; nothing above it can go back. */
    paidTotal: number;
    /** Set on a replacement only. */
    swap: SwapMoney | null;
    blocked: AfterSaleBlock | null;
    /** tenants.settings.after_sale.default_fee_kept; 0 when the store set none. */
    defaultPickupFee: number;
    /** A refund of this order is still open. */
    hasOpenRefund: boolean;
}

type AfterSaleSource = Pick<Order, "id" | "items" | "price" | "is_replacement" | "original_order_id">;

/**
 * What a refund or replacement of one delivered order starts from: every line
 * with what is left to take back (counted the way the database counts it),
 * the store's default pickup fee, and whether a refund is already under way.
 * The order is a sale, or a replacement whose piece comes back in its turn.
 * Read with the caller's own client, so RLS applies on top of the tenant filter.
 */
export async function loadAfterSaleState(
    db: SupabaseClient,
    tenantId: string,
    order: AfterSaleSource,
): Promise<AfterSaleState> {
    // Every refund and replacement hangs on the first sale; its lines say
    // which order of the chain the pieces came from.
    const firstSaleId = order.is_replacement ? order.original_order_id ?? order.id : order.id;
    const [chain, tenant, split] = await Promise.all([
        db
            .from("orders")
            .select("id, status, items, is_return")
            .eq("tenant_id", tenantId)
            .eq("original_order_id", firstSaleId)
            .or("is_return.eq.true,is_replacement.eq.true")
            .is("deleted_at", null),
        db.from("tenants").select("settings").eq("id", tenantId).maybeSingle(),
        order.is_replacement
            ? db
                .from("order_split_log")
                .select("id")
                .eq("tenant_id", tenantId)
                .eq("original_order_id", order.id)
                .is("undone_at", null)
                .limit(1)
            : null,
    ]);
    if (chain.error) throw chain.error;
    if (tenant.error) throw tenant.error;
    if (split?.error) throw split.error;

    const members = (chain.data ?? []) as Array<AfterSaleChild & { is_return: boolean | null }>;
    const rows = members.length === 0
        ? { data: [], error: null }
        : await db
            .from("after_sale_items")
            .select("order_id, original_order_id, original_line_index, qty, amount")
            .eq("tenant_id", tenantId)
            .in("order_id", members.map((m) => m.id))
            .eq("direction", "back");
    if (rows.error) throw rows.error;

    const backRows = (rows.data ?? []) as Array<BackLine & { original_order_id: string }>;
    const sourceOf = new Map(backRows.map((r) => [r.order_id, r.original_order_id]));
    // Orders made before the lines were kept came from the first sale.
    const kids = members.filter((m) => (sourceOf.get(m.id) ?? firstSaleId) === order.id);
    const backLines = backRows.filter((r) => r.original_order_id === order.id);

    const ownRows = backRows.filter((r) => r.order_id === order.id);
    const swap: SwapMoney | null = order.is_replacement && ownRows.length > 0
        ? { first: ownRows.reduce((sum, r) => sum + r.amount, 0), difference: Math.round(order.price) }
        : null;
    const paidTotal = Math.max(0, swap ? swap.first + swap.difference : order.is_replacement ? 0 : Math.round(order.price));

    const items = order.items ?? [];
    const history = refundHistory(items, paidTotal, kids, backLines);
    const settings = afterSaleSettingsSchema.safeParse(tenant.data?.settings ?? {});

    return {
        lines: refundableLines(items, paidTotal, history),
        paidTotal,
        swap,
        blocked: !order.is_replacement ? null : !swap ? "old-swap" : split?.data?.length ? "split-swap" : null,
        defaultPickupFee: settings.success ? settings.data.after_sale?.default_fee_kept ?? 0 : 0,
        hasOpenRefund: kids.some((k) => k.is_return && !SETTLED_REFUND_STATUSES.has(k.status)),
    };
}
