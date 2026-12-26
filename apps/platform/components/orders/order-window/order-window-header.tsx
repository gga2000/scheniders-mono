"use client";

import { DialogTitle } from "@scheniders/ui/dialog";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { cn, getBaseOrderId } from "@/lib/utils";
import type { Order } from "@/lib/supabase";
import { useTextDir } from "@/hooks/use-language";
import { AlertTriangle, CheckCircle, ChevronLeft, ChevronRight, Edit2, Flag, Flame, History, MessageCircle, Minus, Pencil, X } from "lucide-react";
import { PresenceAvatarGroup } from "../presence-avatar-group";
import { AbandonedCartBadge } from "../abandoned-cart-badge";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OW_BTN, OW_ICON_BTN } from "./ui";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";

/**
 * Each importance in the colour of its mark on the order card (amber «مهم»,
 * red «عاجل»), so the window and the list say the same thing. `edge` paints
 * the window's top edge, so an important order is seen before it is read.
 */
const PRIORITIES = [
    { value: "normal", labelKey: "orderDetail.priority.normal", icon: Minus, on: "bg-[var(--ow-on)] text-[var(--ow-on-text)]", mark: "[--pick-bg:var(--ow-on)]", edge: null },
    { value: "high", labelKey: "orderDetail.priority.high", icon: Flag, on: "bg-amber-400 text-amber-950", mark: "[--pick-bg:var(--color-amber-400)]", edge: "bg-amber-400" },
    { value: "urgent", labelKey: "orderDetail.priority.urgent", icon: Flame, on: "bg-red-600 text-white", mark: "[--pick-bg:var(--color-red-600)]", edge: "bg-red-600" },
] as const;

function statusBadgeStyle(status: Order["status"]): string {
    switch (status) {
        case "new": return "bg-orange-200 text-orange-900";
        case "contacted": return "bg-[var(--pastel-yellow)] text-amber-900";
        case "confirmed": return "bg-[var(--pastel-green)] text-green-900";
        case "cancelled": return "bg-gray-200 text-gray-700";
        case "in_transit": return "bg-blue-200 text-blue-900";
        case "delivered": return "bg-[var(--pastel-mint)] text-teal-900";
        case "rejected": return "bg-[var(--pastel-pink)] text-rose-900";
        default: return "bg-gray-100 text-gray-700";
    }
}

/**
 * Top row of the order window: which order this is and what state it is in on
 * the left; moving between orders, history, team chat, edit and close on the
 * right. The status here is a label only: it changes in the row right below.
 */
export function OrderWindowHeader({ m }: { m: OrderDetailsView }) {
    const dir = useTextDir();
    const { closeByButton, onUpdate, order, setOrder, t, orderStatusLabel, isEditing, handleEdit, isEditingId, tempOrderId, idError, isCheckingId, showIdWarning, setShowIdWarning, idCountdown, isSavingId, startIdEdit, cancelIdEdit, handleIdChange, initiateIdSave, confirmIdSave, startOrderConv, activeTab, setActiveTab, handleDiscuss, pager } = m;

    // One press saves the priority; the label moves at once and moves back if the save fails.
    const setPriority = async (priority: Order["priority"]) => {
        const previous = order.priority;
        setOrder((prev) => (prev ? { ...prev, priority } : null));
        const result = await onUpdate(order.id, { priority });
        if (!result.success) setOrder((prev) => (prev ? { ...prev, priority: previous } : null));
    };

    const edge = PRIORITIES.find((p) => p.value === order.priority)?.edge;

    return (
        // The X keeps its corner (the wide right padding); a row without room takes a second line, never the window's edge.
        <div className="relative flex shrink-0 flex-wrap items-center gap-3 py-4 pl-6 pr-[72px]">
            {edge && <span aria-hidden="true" data-priority-edge={order.priority} className={cn("absolute inset-x-0 top-0 h-1", edge)} />}
            <div className="group/id flex items-center gap-1.5">
                <DialogTitle className="flex items-center gap-1.5 font-mono text-[21px] font-extrabold leading-none tracking-tight tabular-nums text-foreground">
                    {order.order_id?.startsWith("CHK-") ? (
                        <>
                            <span className="rounded-md bg-[var(--background)] px-2 py-0.5 text-sm font-bold">CHK</span>
                            <span className="rounded-md bg-[var(--background)] px-2 py-0.5 text-sm font-bold">{getBaseOrderId(order.order_id)}</span>
                        </>
                    ) : (
                        `#${getBaseOrderId(order.order_id)}`
                    )}
                </DialogTitle>
                {!isEditingId && !isEditing && (
                    <button
                        type="button"
                        onClick={startIdEdit}
                        // Beside the number, never over it: the last digit stays readable.
                        className="rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] p-1 text-muted opacity-0 shadow-sm transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/id:opacity-100"
                        title={t("orders.tip.editOrderId")}
                        aria-label={t("orders.tip.editOrderId")}
                    >
                        <Edit2 className="h-2.5 w-2.5" />
                    </button>
                )}
            </div>

            {/* The one part that gives way when the row is full. When the cart was left and who took it: in the source card. */}
            <AbandonedCartBadge order={order} className="min-w-7 max-w-max flex-[999_1_28px] px-2 py-1 text-[11px]" />

            {/* The order's status: a label, not a control (no border). */}
            <span
                data-status={order.is_return ? "return" : order.status}
                className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold", statusBadgeStyle(order.status))}
            >
                <OrderStatusIcon status={order.status} isReturn={order.is_return} className="h-3.5 w-3.5" />
                <span>{orderStatusLabel(order.status, order.is_return)}</span>
            </span>

            <div
                role="group"
                aria-label={t("orderWindow.priority")}
                data-slide-pick=""
                className={cn(
                    "inline-flex h-8 shrink-0 items-center rounded-[10px] border border-[var(--card-border)] p-0.5 [--pick-radius:8px]",
                    PRIORITIES.find((p) => p.value === (order.priority || "normal"))?.mark,
                )}
            >
                {PRIORITIES.map((p) => {
                    const Icon = p.icon;
                    const isActive = order.priority === p.value || (!order.priority && p.value === "normal");
                    return (
                        <button
                            key={p.value}
                            type="button"
                            aria-pressed={isActive}
                            data-priority={p.value}
                            onClick={() => void setPriority(p.value)}
                            className={cn(
                                "inline-flex h-full items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors",
                                isActive ? cn(p.on, "font-bold") : "text-foreground hover:bg-[var(--background)]",
                            )}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            {t(p.labelKey)}
                        </button>
                    );
                })}
            </div>

            {isEditing && (
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[12.5px] font-bold text-amber-800 dark:text-amber-300">
                    <Pencil className="h-3.5 w-3.5" />
                    {t("orderWindow.editing")}
                </span>
            )}

            <span className="h-9 flex-1" />

            <PresenceAvatarGroup orderId={order.id} className="hidden shrink-0 sm:flex" />

            {/* From 1140px, where the window has two columns, on the row's end; below it a line of their own, up to under the X. */}
            <div className="flex shrink-0 items-center gap-3 max-[1140px]:-mr-12 max-[1140px]:w-[calc(100%+48px)]">
                {/* Stepping to another order would drop an edit in progress, so the pager waits. */}
                {!isEditing && pager && (
                    <>
                        <div className="flex shrink-0 items-center gap-1.5">
                            <button type="button" className={OW_ICON_BTN} onClick={pager.onPrev} disabled={!pager.onPrev} title={t("orderWindow.pager.prev")} aria-label={t("orderWindow.pager.prev")}>
                                <ChevronLeft className="h-[17px] w-[17px]" />
                            </button>
                            <span className="px-0.5 text-[12.5px] tabular-nums text-muted">
                                <bdi dir={dir}>{t("orderWindow.pager.position", { n: pager.position, total: pager.total })}</bdi>
                            </span>
                            <button type="button" className={OW_ICON_BTN} onClick={pager.onNext} disabled={!pager.onNext} title={t("orderWindow.pager.next")} aria-label={t("orderWindow.pager.next")}>
                                <ChevronRight className="h-[17px] w-[17px]" />
                            </button>
                        </div>
                        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-[var(--card-border)] max-[1140px]:hidden" />
                    </>
                )}

                <button
                    type="button"
                    onClick={() => setActiveTab(activeTab === "timeline" ? "details" : "timeline")}
                    aria-pressed={activeTab === "timeline"}
                    className={cn(OW_BTN, "max-[1140px]:ml-auto", activeTab === "timeline" && "border-[var(--ink)] bg-[var(--ink)] text-white hover:bg-[var(--ink)]")}
                >
                    <History className="h-4 w-4" />
                    {t("orderDetail.history")}
                </button>
                <button type="button" onClick={handleDiscuss} disabled={startOrderConv.isPending} className={OW_BTN}>
                    <MessageCircle className="h-4 w-4" />
                    {t("chat.discussOrder", "Discuss")}
                    <PlanTabLock feature="team.chat" />
                </button>
                {!isEditing && (
                    <button
                        type="button"
                        onClick={() => {
                            // Editing happens on the details view; from «السجل» there is nothing to edit.
                            setActiveTab("details");
                            handleEdit();
                        }}
                        className={cn(OW_BTN, "border-[1.5px] border-foreground")}
                    >
                        <Pencil className="h-[15px] w-[15px]" />
                        {t("orderDetail.edit")}
                    </button>
                )}
            </div>
            <button
                type="button"
                onClick={closeByButton}
                className={cn(OW_ICON_BTN, "absolute right-6 top-4 border-transparent bg-[var(--background)] hover:bg-[var(--card-border)]")}
                title={t("orders.tip.close")}
                aria-label={t("orders.tip.close")}
            >
                <X className="h-[18px] w-[18px]" />
            </button>

            {/* Changing the order id: a small editor under the id, then a timed warning. */}
            {isEditingId && (
                <div className="absolute left-6 top-3 z-10 flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-lg">
                    <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 font-mono text-sm text-muted">#</span>
                        <input
                            value={tempOrderId}
                            onChange={(e) => handleIdChange(e.target.value)}
                            className={cn(
                                "w-44 rounded-lg border bg-[var(--card-bg)] py-1.5 pl-6 pr-2 font-mono text-sm font-bold text-foreground focus:outline-none focus:ring-2",
                                idError ? "border-red-300 focus:ring-red-200" : "border-[var(--card-border)] focus:ring-[var(--card-border)]",
                            )}
                            placeholder={t("orders.tip.orderIdPlaceholder")}
                            autoFocus
                        />
                        {isCheckingId && (
                            <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                <div className="h-3 w-3 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                            </div>
                        )}
                    </div>
                    <button type="button" onClick={initiateIdSave} disabled={!!idError || !tempOrderId} className="rounded-lg bg-green-100 p-1.5 text-green-700 hover:bg-green-200 disabled:opacity-50" aria-label={t("orderDetail.save")}>
                        <CheckCircle className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={cancelIdEdit} className="rounded-lg bg-[var(--background)] p-1.5 text-foreground hover:bg-[var(--card-border)]" aria-label={t("orderDetail.cancel")}>
                        <X className="h-4 w-4" />
                    </button>
                    {idError && (
                        <div role="alert" className="absolute left-0 top-full z-20 mt-2 whitespace-nowrap rounded bg-red-600 px-2 py-1 text-xs text-white shadow-lg">
                            {idError}
                        </div>
                    )}
                </div>
            )}

            {showIdWarning && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
                    <div className="w-full max-w-sm rounded-2xl border-2 border-red-100 bg-white p-6 shadow-2xl">
                        <div className="flex flex-col items-center gap-4 text-center">
                            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
                                <AlertTriangle className="h-8 w-8 text-red-600" />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-gray-900 dark:text-foreground">{t("orderDetail.warningChangeId")}</h3>
                                <p className="mt-2 text-sm text-gray-500 dark:text-muted-foreground">{t("orderDetail.warningChangeIdDesc")}</p>
                                <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-white/10 dark:bg-white/5">
                                    <div className="flex items-center justify-center gap-2 text-sm">
                                        <span className="text-gray-500 dark:text-muted-foreground line-through">#{order.order_id}</span>
                                        <span className="text-gray-400">→</span>
                                        <span className="font-bold text-gray-900 dark:text-foreground">#{tempOrderId}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="w-full pt-2">
                                <button
                                    type="button"
                                    onClick={confirmIdSave}
                                    disabled={idCountdown > 0 || isSavingId}
                                    className="w-full rounded-xl bg-red-600 py-3 font-bold text-white transition-all hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {idCountdown > 0 ? t("orderDetail.waitConfirm", { count: idCountdown }) : isSavingId ? t("orderDetail.saving") : t("orderDetail.confirmChange")}
                                </button>
                                <button type="button" onClick={() => setShowIdWarning(false)} className="mt-3 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-muted-foreground dark:hover:text-foreground">
                                    {t("orderDetail.cancel")}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
