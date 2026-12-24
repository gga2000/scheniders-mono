import type { Order } from "@/types/order";

/** Attribution and reason fields that ride along with a status change. */
export type StatusUpdateContext = {
    rejectionReason?: string;
    rejectionReasonId?: string;
    changedByName?: string;
    changedByAvatar?: string;
    /** A refund or replacement order's reason is why it was made, not why it was refused: keep it. */
    keepReason?: boolean;
};

/** Whether a status change leaves the order's stored reason alone (`keepReason`). */
export function keepsReason(order: { is_return?: boolean | null; is_replacement?: boolean | null } | null | undefined): boolean {
    return Boolean(order?.is_return || order?.is_replacement);
}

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
    const clearsReason = status !== "cancelled" && status !== "rejected" && !ctx.keepReason;
    if (ctx.rejectionReason) {
        updateData.rejection_reason = ctx.rejectionReason;
    } else if (clearsReason) {
        loose.rejection_reason = null;
    }
    if (ctx.rejectionReasonId !== undefined) {
        loose.reason_id = ctx.rejectionReasonId || null;
    } else if (clearsReason) {
        loose.reason_id = null;
    }
    if (status === "cancelled") updateData.cancelled_at = new Date().toISOString();
    if (ctx.changedByName) updateData.last_status_changed_by_name = ctx.changedByName;
    if (ctx.changedByAvatar) updateData.last_status_changed_by_avatar = ctx.changedByAvatar;
    return updateData;
}
