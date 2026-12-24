import { createOrderAction } from "@/app/actions/orders";
import { freshAccessToken } from "@/lib/authed-fetch";
import { isConnectionFailure } from "@/lib/connection";
import { insertWithId } from "@/lib/insert-once";
import { routeCreateOrderDate } from "@/lib/order-date-guard";
import { versionAfter, type LandedWrite } from "@/lib/order-turns";
import { clearCreateOrderDraftOf } from "@/lib/orders/create-order-draft";
import { OUTBOX_KEEP_MS, type KeptChange, type LeftChange, type OutboxChange } from "@/lib/outbox";
import { orderRepository } from "@/lib/repositories/order-repository";
import type { Order } from "@/types/order";

/** A kept change that will not be saved, and why: too old, or the server's refusal. */
export interface FailedChange {
    kept: KeptChange;
    reason: "old" | { error: unknown };
}
export interface SendResult {
    sent: number;
    failed: FailedChange[];
    /** The line dropped: the rest is still kept, for the next time. */
    interrupted: boolean;
}

async function createOrder({ order: { custom_created_at, ...order } }: Extract<OutboxChange, { kind: "orderCreate" }>): Promise<void> {
    const made = await createOrderAction(order, await freshAccessToken());
    if (!made.success || !made.data) throw new Error(made.error || "Failed to create order");
    // The form would bring this same order back as an unfinished one.
    clearCreateOrderDraftOf(window.localStorage, order.idempotency_key);
    const { createdAt, scheduledDate } = routeCreateOrderDate(custom_created_at);
    const dates: Partial<Order> = {};
    if (createdAt) dates.created_at = createdAt;
    if (scheduledDate) dates.scheduled_date = scheduledDate;
    if (Object.keys(dates).length > 0) await orderRepository.update(made.data.id, dates);
}

async function sendOne(change: OutboxChange, landed: Map<string, LandedWrite>): Promise<void> {
    if (change.kind === "orderCreate") return createOrder(change);
    if (change.kind === "note") {
        const { id, ...row } = change.row;
        await insertWithId(change.table, id, row);
        return;
    }
    const { orderId, expectedVersion: base } = change;
    const version = await versionAfter(orderId, base, landed.get(orderId) ?? null);
    const order = change.kind === "orderEdit"
        ? await orderRepository.update(orderId, change.updates, version)
        : await orderRepository.updateStatus(
            orderId, change.status, change.rejectionReason, change.changedByName, change.changedByAvatar, version, change.rejectionReasonId, change.keepReason,
        );
    if (order.version !== undefined) landed.set(orderId, { base, version: order.version });
}

/** Send what closed pages left, oldest first, one at a time: a later change may build on an earlier one. */
export async function sendLeftChanges(left: readonly LeftChange[], now: number): Promise<SendResult> {
    const result: SendResult = { sent: 0, failed: [], interrupted: false };
    const landed = new Map<string, LandedWrite>();
    for (const kept of left) {
        if (now - kept.at > OUTBOX_KEEP_MS) {
            result.failed.push({ kept, reason: "old" });
            kept.forget();
            continue;
        }
        try {
            await sendOne(kept.change, landed);
            result.sent += 1;
        } catch (error) {
            if (isConnectionFailure(error)) return { ...result, interrupted: true };
            result.failed.push({ kept, reason: { error } });
        }
        kept.forget();
    }
    return result;
}
