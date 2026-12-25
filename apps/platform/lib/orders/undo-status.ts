import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { ORDER_STATUSES } from "@/lib/order-status-labels";
import type { Order, OrderStatus } from "@/types/order";

/** What taking back an order's last status change means. */
export type UndoStep =
    /** The returns desk took the order in: undo_return also puts its pieces back where they were. */
    | { kind: "desk" }
    | { kind: "status"; to: OrderStatus }
    /** The history names no earlier status. */
    | { kind: "none" };

const historySchema = z.array(z.object({ from_status: z.string().nullable() }));
const ledgerSchema = z.array(z.object({ reason: z.string() }));

const UNDOABLE: ReadonlySet<OrderStatus> = new Set<OrderStatus>(["delivered", "completed", "rejected", "cancelled", "no_response", "return_pending"]);

/** A waiting refund has nothing to take back: "delivered" for it means the customer was paid. */
export function canUndoStatus(order: Pick<Order, "status" | "is_return">): boolean {
    return UNDOABLE.has(order.status) && !(order.status === "return_pending" && order.is_return);
}

/** Where the order stood before its present status, read from its own history. */
export async function readUndoStep(tenantId: string, order: Pick<Order, "id" | "status">): Promise<UndoStep> {
    if (order.status === "rejected") {
        const { data, error } = await supabase
            .from("inventory_ledger")
            .select("reason")
            .eq("tenant_id", tenantId)
            .eq("order_id", order.id)
            .or("reason.like.return:*,reason.like.undo_return:*")
            .order("created_at", { ascending: false })
            .limit(1);
        if (error) throw error;
        if (ledgerSchema.parse(data)[0]?.reason.startsWith("return:")) return { kind: "desk" };
    }

    const { data, error } = await supabase
        .from("order_status_history")
        .select("from_status")
        .eq("tenant_id", tenantId)
        .eq("order_id", order.id)
        .eq("to_status", order.status)
        .neq("from_status", order.status)
        .order("changed_at", { ascending: false })
        .limit(1);
    if (error) throw error;
    const from = ORDER_STATUSES.find((status) => status === historySchema.parse(data)[0]?.from_status);
    return from ? { kind: "status", to: from } : { kind: "none" };
}
