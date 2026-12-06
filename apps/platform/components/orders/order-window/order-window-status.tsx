"use client";

import { Fragment } from "react";
import { CheckCircle, Lock, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTextDir } from "@/hooks/use-language";
import type { Order } from "@/lib/supabase";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OW_BTN } from "./ui";

/** The normal road of an order, left to right. */
export const STATUS_PATH: readonly Order["status"][] = ["new", "contacted", "confirmed", "in_transit", "delivered", "completed"];
/** Side statuses an order can sit in and come back from. */
export const STATUS_SIDE: readonly Order["status"][] = ["pending_checkout", "no_response", "suspended", "return_pending"];
/** The two that close an order. They sit apart at the end of the row and ask for a reason first. */
export const STATUS_ENDS: readonly Order["status"][] = ["cancelled", "rejected"];

/**
 * The status row under the header: one press moves the order. While editing it
 * gives way to one line that says the status is parked until the edit is saved.
 */
export function OrderWindowStatus({ m }: { m: OrderDetailsView }) {
    const dir = useTextDir();
    const { onStatusUpdate, order, isEditing, isUpdatingStatus, handleStatusChange, quickActions, t, orderStatusLabel } = m;
    if (!onStatusUpdate) return null;

    const frame = "shrink-0 border-y border-[var(--card-border)] bg-[var(--ow-soft)] px-6";

    if (isEditing) {
        return (
            <div className={cn(frame, "flex items-center gap-2 py-2.5 text-[12.5px] text-muted")}>
                <Lock className="h-3.5 w-3.5 shrink-0" />
                {/* Its own direction, so the sentence keeps its order and full stops inside the LTR app. */}
                <bdi dir={dir}>{t("orderWindow.status.locked", { status: orderStatusLabel(order.status, order.is_return) })}</bdi>
            </div>
        );
    }

    const pathIndex = STATUS_PATH.indexOf(order.status);

    const pill = (status: Order["status"]) => {
        const action = quickActions.find((a) => a.status === status);
        if (!action) return null;
        const Icon = action.icon;
        const isCurrent = order.status === status;
        return (
            <button
                key={status}
                type="button"
                data-status-option={status}
                data-current={isCurrent ? "" : undefined}
                aria-pressed={isCurrent}
                onClick={() => handleStatusChange(status)}
                disabled={isUpdatingStatus || isCurrent}
                className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] border px-3 text-[12.5px] font-semibold transition-all",
                    action.bgColor,
                    action.textColor,
                    isCurrent
                        ? "border-current font-bold shadow-sm ring-2 ring-current ring-offset-2 ring-offset-[var(--ow-soft)]"
                        : cn("border-current/25 active:scale-95", action.hoverColor),
                    isUpdatingStatus && "cursor-wait opacity-50",
                )}
            >
                <Icon className="h-3.5 w-3.5" />
                {action.label}
            </button>
        );
    };

    return (
        <div className={cn(frame, "flex flex-col gap-2 py-3")}>
            <div className="flex flex-wrap items-center gap-1.5">
                <span className="w-[86px] shrink-0 text-xs text-muted">{t("orderWindow.status.path")}</span>
                {STATUS_PATH.map((status, i) => (
                    <Fragment key={status}>
                        {i > 0 && (
                            <span aria-hidden="true" className={cn("h-0.5 w-4 shrink-0 rounded-full", pathIndex >= i ? "bg-foreground" : "bg-[var(--card-border)]")} />
                        )}
                        {pill(status)}
                    </Fragment>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
                <span className="w-[86px] shrink-0 text-xs text-muted">{t("orderWindow.status.other")}</span>
                {STATUS_SIDE.map(pill)}
                <span aria-hidden="true" className="mx-2 h-6 w-px shrink-0 bg-[var(--card-border)]" />
                {STATUS_ENDS.map(pill)}

                {/* A refund waiting on its money: say how the hand-over went. */}
                {order.is_return && order.status === "return_pending" && (
                    <>
                        <span aria-hidden="true" className="mx-2 h-6 w-px shrink-0 bg-[var(--card-border)]" />
                        <button type="button" onClick={() => handleStatusChange("refund_delivered")} disabled={isUpdatingStatus} className={cn(OW_BTN, "h-8 text-emerald-700 dark:text-emerald-400")}>
                            <CheckCircle className="h-3.5 w-3.5" />
                            {t("orderDetail.refundDelivered")}
                        </button>
                        <button type="button" onClick={() => handleStatusChange("refund_failed")} disabled={isUpdatingStatus} className={cn(OW_BTN, "h-8 text-red-700 dark:text-red-400")}>
                            <XCircle className="h-3.5 w-3.5" />
                            {t("orderDetail.refundFailed")}
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
