"use client";

import { Fragment } from "react";
import { CheckCircle, ChevronDown, MoreHorizontal, XCircle } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@scheniders/ui/dropdown-menu";
import { cn } from "@/lib/utils";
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
 * The order's journey under the header, in one row: the normal road as
 * pills, and the side and closing statuses behind «حالة ثانية». An order that
 * sits in one of those shows it as a pill at the end of the row. While
 * editing the row is hidden: the status waits until the edit is saved.
 */
export function OrderWindowStatus({ m }: { m: OrderDetailsView }) {
    const { onStatusUpdate, order, isEditing, isUpdatingStatus, handleStatusChange, quickActions, t } = m;
    if (!onStatusUpdate || isEditing) return null;

    const pathIndex = STATUS_PATH.indexOf(order.status);
    const offPath = pathIndex < 0 && [...STATUS_SIDE, ...STATUS_ENDS].includes(order.status) ? order.status : null;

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

    const menuItem = (status: Order["status"]) => {
        const action = quickActions.find((a) => a.status === status);
        if (!action || order.status === status) return null;
        const Icon = action.icon;
        return (
            <DropdownMenuItem key={status} data-status-option={status} onSelect={() => handleStatusChange(status)} className="gap-2.5 rounded-lg py-2 text-[13px] font-semibold">
                <span aria-hidden="true" className={cn("flex h-6 w-6 items-center justify-center rounded-md", action.bgColor, action.textColor, "dark:bg-white/10 dark:text-inherit")}>
                    <Icon className="h-3.5 w-3.5" />
                </span>
                {action.label}
            </DropdownMenuItem>
        );
    };

    return (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-y border-[var(--card-border)] bg-[var(--ow-soft)] px-6 py-3 max-[900px]:gap-x-1">
            {STATUS_PATH.map((status, i) => (
                <Fragment key={status}>
                    {i > 0 && (
                        <span aria-hidden="true" className={cn("h-0.5 w-4 shrink-0 rounded-full max-[900px]:w-2", pathIndex >= i ? "bg-foreground dark:bg-foreground" : "bg-[var(--card-border)]")} />
                    )}
                    {pill(status)}
                </Fragment>
            ))}

            <span aria-hidden="true" className="mx-1.5 h-6 w-px shrink-0 bg-[var(--card-border)] max-[900px]:hidden" />
            {offPath && pill(offPath)}
            <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild disabled={isUpdatingStatus}>
                    <button type="button" className={cn(OW_BTN, "h-8 rounded-[10px] text-[12.5px] text-foreground/80")} data-status-more="">
                        <MoreHorizontal className="h-4 w-4" />
                        {t("orderWindow.status.other")}
                        <ChevronDown className="h-3.5 w-3.5 text-muted" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="z-[70] min-w-[200px] rounded-xl p-1.5">
                    {STATUS_SIDE.map(menuItem)}
                    <DropdownMenuSeparator />
                    {STATUS_ENDS.map(menuItem)}
                </DropdownMenuContent>
            </DropdownMenu>

            {/* A refund waiting on its money: say how the hand-over went. */}
            {order.is_return && order.status === "return_pending" && (
                <>
                    <span aria-hidden="true" className="mx-1.5 h-6 w-px shrink-0 bg-[var(--card-border)]" />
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
    );
}
