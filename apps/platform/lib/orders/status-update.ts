import type { Order } from "@/types/order";

/** Attribution and reason fields that ride along with a status change. */
export type StatusUpdateContext = {
    rejectionReason?: string;
    rejectionReasonId?: string;
    changedByName?: string;
    changedByAvatar?: string;
};

/**
 * The column set a status change writes: the status, the cancel time, the
 * rejection reason (cleared when moving to a non-rejecting status) and the
 * actor. Shared by the single-order and batched paths so they cannot drift.
 * The sale day (delivered_at) is the database's to stamp: orders_stamp_delivered_at
 * sets it when the order enters delivered or completed and never re-dates it
 * between the two (audit OR-9).
 */
export function buildStatusUpdate(status: Order["status"], ctx: StatusUpdateContext): Partial<Order> {
    const updateData: Partial<Order> = { status };
    const loose = updateData as Record<string, unknown>;
    if (ctx.rejectionReason) {
        updateData.rejection_reason = ctx.rejectionReason;
    } else if (status !== "cancelled" && status !== "rejected") {
        loose.rejection_reason = null;
    }
    if (ctx.rejectionReasonId !== undefined) {
        loose.reason_id = ctx.rejectionReasonId || null;
    } else if (status !== "cancelled" && status !== "rejected") {
        loose.reason_id = null;
    }
    if (status === "cancelled") updateData.cancelled_at = new Date().toISOString();
    if (ctx.changedByName) updateData.last_status_changed_by_name = ctx.changedByName;
    if (ctx.changedByAvatar) updateData.last_status_changed_by_avatar = ctx.changedByAvatar;
    return updateData;
}
