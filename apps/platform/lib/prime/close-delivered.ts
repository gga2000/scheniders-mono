import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { resolveStatusForOrder } from "@/lib/order-status-machine";
import { buildStatusUpdate, keepsReason } from "@/lib/orders/status-update";
import { primeAmountAgrees, primeDeliveredOtherwise } from "@/lib/prime/delivered-amount";
import type { PrimeClient } from "@/lib/prime/client";
import { finishDayPatch, primeFinishedAt } from "@/lib/prime/finish-day";
import { actorName } from "@/lib/prime/payment-check";
import { clearPrimeAttention } from "@/lib/prime/status-map";
import type { Order } from "@/types/order";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

type Row = {
    case_id: number;
    shipment_status: string | null;
    receipt_amount_iqd: number | null;
    orders: Pick<Order, "id" | "status" | "version" | "price" | "delivery_fee" | "payment_status" | "is_return" | "is_replacement" | "is_gift" | "payer" | "attention_reasons">;
};

export type PrimeCloseDeliveredResult = { ok: true; status: Order["status"] } | { ok: false; reason: "not_found" | "not_waiting" | "amount_differs" | "conflict" };

/**
 * A person confirms an order Prime delivered while ours is still open (in
 * part, at another price, or opened again after its delivery): it
 * moves to delivered (a refund to refund_delivered). Refused while Prime's
 * amount is not the order's, so the price is put right first and the payment
 * matches later. The press can come weeks after the trip, so the order takes
 * the day Prime finished it and the money lands in the right month.
 */
export async function closePrimeDelivered(db: ServiceDb, client: PrimeClient | null, tenantId: string, orderId: string, userId: string): Promise<PrimeCloseDeliveredResult> {
    const { data, error } = await db
        .from("prime_shipments")
        .select("case_id, shipment_status, receipt_amount_iqd, orders!inner(id, status, version, price, delivery_fee, payment_status, is_return, is_replacement, is_gift, payer, attention_reasons)")
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId)
        .eq("orders.tenant_id", tenantId)
        .is("orders.deleted_at", null)
        .is("cancelled_at", null)
        .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return { ok: false, reason: "not_found" };
    const row = data as unknown as Row;
    const order = row.orders;
    const delivered = row.shipment_status === "DELIVERED" || primeDeliveredOtherwise(row.shipment_status);
    if (!delivered || (order.status !== "confirmed" && order.status !== "in_transit")) return { ok: false, reason: "not_waiting" };
    if (!primeAmountAgrees(row.receipt_amount_iqd, order)) return { ok: false, reason: "amount_differs" };

    const status = resolveStatusForOrder(order, "delivered");
    const { data: written, error: writeError } = await db
        .from("orders")
        .update({
            ...buildStatusUpdate(status, { changedByName: (await actorName(db, userId)) ?? undefined, keepReason: keepsReason(order) }),
            ...(client ? finishDayPatch(order, await primeFinishedAt(client, row.case_id)) : {}),
            ...clearPrimeAttention(order.attention_reasons),
        })
        .eq("tenant_id", tenantId)
        .eq("id", order.id)
        .eq("version", order.version)
        .select("id");
    if (writeError) throw new Error(writeError.message);
    return written && written.length > 0 ? { ok: true, status } : { ok: false, reason: "conflict" };
}
