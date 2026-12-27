"use client";

import { Ban, CalendarClock, Copy, Flag, Flame, History, MessagesSquare, Minus, PackagePlus, RotateCcw, Scissors, Send, ShieldCheck, Trash2, type LucideIcon } from "lucide-react";
import type { OrderDetailsView } from "@/components/orders/order-details/use-order-details-model";
import { SplitUndoEntry } from "@/components/orders/order-details/split-undo-entry";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { toast } from "@/hooks/use-toast";
import { useUndoStatus } from "@/hooks/use-undo-status";
import { scheduleDayFromToday } from "@/lib/order-format-utils";
import { canMoveToTrash } from "@/lib/order-trash";
import { cn, copyOrderToClipboard } from "@/lib/utils";
import type { Order } from "@/types/order";

const PRIORITIES: { value: NonNullable<Order["priority"]>; icon: LucideIcon; on: string }[] = [
    { value: "normal", icon: Minus, on: "bg-foreground text-[var(--card-bg)]" },
    { value: "high", icon: Flag, on: "bg-amber-400 text-amber-950" },
    { value: "urgent", icon: Flame, on: "bg-red-600 text-white" },
];

const SPLITTABLE: ReadonlySet<Order["status"]> = new Set(["confirmed", "in_transit", "delivered"]);

interface OrderMoreSheetProps {
    m: OrderDetailsView;
    open: boolean;
    onClose: () => void;
    onOpenHistory: () => void;
}

/** Everything an order can do besides its next step. */
export function OrderMoreSheet({ m, open, onClose, onOpenHistory }: OrderMoreSheetProps) {
    const { order, setOrder, onUpdate, onDelete, t, isBlacklisted, canBlock, canUnblock, setBlacklistDialogMode, setBlacklistDialogOpen, startOrderConv, handleDiscuss, handleReorder, handleSendTemplate, isSendingTemplate, setShowSplitDialog, handleDeleteClick, onStatusUpdate, handleStatusChange } = m;
    const { canUndo, undo } = useUndoStatus(order, (_, status) => handleStatusChange(status));

    /** Runs a choice and puts the sheet away. */
    const pick = (action: () => void) => () => {
        onClose();
        action();
    };

    /** One small change of the order, shown at once and taken back if it is not saved. */
    const change = async <K extends "priority" | "scheduled_date">(key: K, value: Order[K]) => {
        const before = order[key];
        const put = (next: Order[K]) => setOrder((current) => (current?.id === order.id ? { ...current, [key]: next } : current));
        put(value);
        const result = await onUpdate(order.id, { [key]: value });
        if (!result.success) put(before);
    };

    const copyInfo = async () => {
        if (await copyOrderToClipboard(order)) toast.success(t("phone.order.copied"));
        else toast.error(t("phone.order.copyFailed"));
    };

    const priority = order.priority ?? "normal";
    const tomorrow = scheduleDayFromToday(1);
    const isTomorrow = order.scheduled_date === tomorrow;
    const blocked = isBlacklisted(order.phone);
    const tiles = [
        { key: "history", icon: <History />, label: t("orderDetail.history"), onClick: onOpenHistory, busy: false },
        { key: "copy", icon: <Copy />, label: t("phone.order.copyInfo"), onClick: () => void copyInfo(), busy: false },
        { key: "reorder", icon: <PackagePlus />, label: t("orderDetail.reorder"), onClick: handleReorder, busy: false },
        { key: "discuss", icon: <MessagesSquare />, label: t("chat.discussOrder", "Discuss"), onClick: () => void handleDiscuss(), busy: startOrderConv.isPending },
    ];

    return (
        <PhoneActionSheet open={open} onClose={onClose} title={t("phone.order.options")} data-testid="phone-more-sheet">
            <div className="grid grid-cols-4 gap-2">
                {tiles.map(({ key, icon, label, onClick, busy }) => (
                    <button key={key} type="button" onClick={pick(onClick)} disabled={busy} className="flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-[20px] bg-foreground/[0.06] px-1.5 text-center text-[14px] font-bold leading-tight text-foreground active:scale-[0.97] disabled:opacity-50 [&_svg]:h-6 [&_svg]:w-6">
                        {icon}
                        <span className="flex items-center gap-1 [&_svg]:h-3.5 [&_svg]:w-3.5">
                            {label}
                            {key === "discuss" && <PlanTabLock feature="team.chat" />}
                        </span>
                    </button>
                ))}
            </div>

            <p className="px-1 pb-2 pt-5 text-[14px] font-bold text-[var(--foreground-muted)]">{t("orderWindow.priority")}</p>
            <div className="grid grid-cols-3 gap-1.5 rounded-[20px] bg-foreground/[0.06] p-1.5" role="group" aria-label={t("orderWindow.priority")}>
                {PRIORITIES.map(({ value, icon: Icon, on }) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={priority === value}
                        onClick={() => { if (priority !== value) void change("priority", value); }}
                        className={cn("flex min-h-[50px] items-center justify-center gap-1.5 rounded-[15px] text-[16px] font-bold active:scale-[0.98]", priority === value ? on : "text-foreground")}
                    >
                        <Icon className="h-[18px] w-[18px]" />
                        {t(`orderDetail.priority.${value}`)}
                    </button>
                ))}
            </div>

            <div className="mt-4">
                {onStatusUpdate && canUndo && <PhoneActionRow icon={<RotateCcw />} label={t("orders.card.undoStatus")} onClick={pick(() => void undo())} />}
                {order.status === "new" && (
                    <PhoneActionRow icon={<Send />} label={t("orderWindow.sendTemplate")} hint={t("orderDetail.sendConfirmTooltip")} disabled={isSendingTemplate} onClick={pick(() => void handleSendTemplate())} />
                )}
                <PhoneActionRow
                    icon={<CalendarClock />}
                    label={isTomorrow ? t("orderDetail.clearSchedule") : t("phone.order.tomorrow")}
                    hint={isTomorrow ? t("phone.order.isTomorrow") : undefined}
                    selected={isTomorrow}
                    onClick={pick(() => void change("scheduled_date", isTomorrow ? null : tomorrow))}
                />
                {SPLITTABLE.has(order.status) && !order.is_return && (order.items?.length ?? 0) > 1 && (
                    <PhoneActionRow icon={<Scissors />} label={t("orderWindow.split")} onClick={pick(() => setShowSplitDialog(true))} />
                )}
                {!order.is_return && (
                    <SplitUndoEntry m={m} className="flex min-h-[60px] w-full items-center gap-3 rounded-[20px] px-5 text-start text-[17px] font-bold text-foreground active:bg-foreground/[0.06] disabled:opacity-45" />
                )}
                {blocked && canUnblock && (
                    <PhoneActionRow icon={<ShieldCheck />} label={t("orderDetail.unblacklist")} onClick={pick(() => { setBlacklistDialogMode("remove"); setBlacklistDialogOpen(true); })} />
                )}
                {!blocked && canBlock && (
                    <PhoneActionRow icon={<Ban />} label={t("orderDetail.addBlacklist")} onClick={pick(() => { setBlacklistDialogMode("add"); setBlacklistDialogOpen(true); })} />
                )}
                {onDelete && canMoveToTrash(order) && <PhoneActionRow danger icon={<Trash2 />} label={t("orderWindow.delete")} onClick={pick(handleDeleteClick)} />}
            </div>
        </PhoneActionSheet>
    );
}
