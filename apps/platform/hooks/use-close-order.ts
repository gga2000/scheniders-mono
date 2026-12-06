"use client";

import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSetShieldExcused } from "@/hooks/use-shield-excuse";
import type { Order } from "@/lib/supabase";

type StatusWriter = (id: string, status: Order["status"], reason?: string, reasonId?: string) => Promise<unknown> | unknown;

/** updateOrderStatus resolves { success: false } when the write failed or a newer change replaced it. */
export function statusWriteSucceeded(result: unknown): boolean {
    return !(typeof result === "object" && result !== null && "success" in result && result.success === false);
}

/**
 * Close one order from the cancel or reject dialog. Once the write lands, a
 * toast says so with an Undo that puts the order back in the status it had:
 * the database then re-holds its stock and clears the reason and the "our
 * fault" mark, as for any status change. Resolves true when the order closed.
 *
 * Shared by the orders list and the order window, so both close an order the
 * same way.
 */
export function useCloseOrder(onStatusUpdate: StatusWriter) {
    const { t } = useLanguage();
    const setShieldExcused = useSetShieldExcused();

    return async (
        order: Order,
        status: "cancelled" | "rejected",
        reason: string,
        reasonId: string | undefined,
        ourFault: boolean,
    ): Promise<boolean> => {
        const previous = order.status;
        const result = await onStatusUpdate(order.id, status, reason, reasonId);
        if (!statusWriteSucceeded(result)) return false;
        // "Our fault": the order costs the customer no Shield points.
        if (ourFault) {
            await setShieldExcused.mutateAsync({ orderId: order.id, excused: true }).catch(() => {
                toast({ title: t("shield.excuse.failed"), variant: "error" });
            });
        }
        const id = order.sequence_number ? String(order.sequence_number) : order.order_id;
        const undo = async () => {
            const undone = await onStatusUpdate(order.id, previous);
            if (statusWriteSucceeded(undone)) toast.success(t("orders.toast.undone"));
        };
        toast.success(t(status === "rejected" ? "orders.cxl.toast.rejected" : "orders.cxl.toast.cancelled", { id }), {
            description: reason,
            duration: 10_000,
            action: {
                label: t("orders.cxl.undo"),
                onClick: () => {
                    void undo();
                },
            },
        });
        return true;
    };
}
