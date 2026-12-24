"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Archive, CalendarClock, Check, ChevronDown, MessageCircle, Trash2, X } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@scheniders/ui/dropdown-menu";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { useLanguage } from "@/hooks/use-language";
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { getOrderStatusLabel, type OrderStatusKey } from "@/lib/order-status-labels";
import { cn } from "@/lib/utils";

/** What the ticked orders can be put through (use-order-bulk-operations, guarded by the orders page). */
export interface OrdersBulkActions {
    confirm: () => void;
    contacted: () => void;
    deliver: () => void;
    reject: () => void;
    completed: () => void;
    inTransit: () => void;
    noResponse: () => void;
    setNew: () => void;
    archive: () => void;
    remove: () => void;
    suspend: () => void;
    reschedule: () => void;
}

/** The status menu, in the order an order moves; confirm has its own button. */
const STATUS_ACTIONS: ReadonlyArray<{ status: OrderStatusKey; action: keyof OrdersBulkActions }> = [
    { status: "new", action: "setNew" },
    { status: "contacted", action: "contacted" },
    { status: "no_response", action: "noResponse" },
    { status: "in_transit", action: "inTransit" },
    { status: "delivered", action: "deliver" },
    { status: "completed", action: "completed" },
    { status: "suspended", action: "suspend" },
    { status: "rejected", action: "reject" },
];

const GHOST = "inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-white/85 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 disabled:cursor-not-allowed disabled:opacity-50";

interface OrdersBulkBarProps {
    selectedCount: number;
    actions: OrdersBulkActions;
    onSendTemplate: () => void;
    onClear: () => void;
    /** Offers the rest of the list when only its first page is ticked; absent otherwise. */
    selectAll?: { count: number; onSelect: () => void };
    disabled?: boolean;
}

/**
 * Everything ticked orders can go through, in one bar at the bottom of the
 * screen (Ali, 24 Dec: one bar, not two). It floats over the page, so ticking
 * an order never moves the list.
 */
export function OrdersBulkBar({ selectedCount, actions, onSendTemplate, onClear, selectAll, disabled = false }: OrdersBulkBarProps) {
    const { t, language } = useLanguage();

    return (
        <AnimatePresence>
            {selectedCount > 0 && (
                <motion.div
                    data-orders-bulk-bar
                    role="toolbar"
                    aria-label={t("orders.ui.selectedCount", { count: selectedCount })}
                    initial={{ opacity: 0, y: 24, x: "-50%" }}
                    animate={{ opacity: 1, y: 0, x: "-50%" }}
                    exit={{ opacity: 0, y: 24, x: "-50%" }}
                    transition={{ duration: 0.2 }}
                    className="fixed bottom-5 left-1/2 z-50 flex max-w-[calc(100vw-1.5rem)] items-center gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-[#1E1E1E] p-2 text-white shadow-2xl scrollbar-hide max-md:bottom-24 dark:border-white/15 dark:bg-[#2d2c29]"
                >
                    <button type="button" onClick={onClear} aria-label={t("orders.ui.clearSelection")} title={t("orders.ui.clearSelection")} className={cn(GHOST, "w-10 justify-center px-0")}>
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <bdi className="shrink-0 whitespace-nowrap pe-2 text-sm font-bold tabular-nums">
                        {t("orders.ui.selectedCount", { count: selectedCount })}
                    </bdi>
                    {selectAll && (
                        <button type="button" onClick={selectAll.onSelect} className={cn(GHOST, "underline underline-offset-4")}>
                            {t("orders.ui.selectAllN", { count: selectAll.count })}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={actions.confirm}
                        disabled={disabled}
                        className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-4 text-sm font-bold text-[#161513] outline-none hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white/60 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        {t("orders.bulk.confirm")}
                    </button>

                    <DropdownMenu>
                        <DropdownMenuTrigger disabled={disabled} className={cn(GHOST, "bg-white/10 data-[state=open]:bg-white/20")}>
                            {t("orders.bulk.changeStatus")}
                            <ChevronDown className="h-4 w-4 opacity-70" aria-hidden="true" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent side="top" align="center" sideOffset={12} className="min-w-48">
                            {STATUS_ACTIONS.map(({ status, action }) => (
                                <DropdownMenuItem
                                    key={status}
                                    onSelect={actions[action]}
                                    className={cn("cursor-pointer gap-2.5 py-2 font-medium", status === "rejected" && "text-rose-600 focus:text-rose-600 dark:text-rose-400 dark:focus:text-rose-400")}
                                >
                                    <OrderStatusIcon status={status} className="h-4 w-4 opacity-70" />
                                    {getOrderStatusLabel(status, language)}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <button type="button" onClick={onSendTemplate} disabled={disabled} className={GHOST}>
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        {t("orders.bulk.sendTemplate")}
                        <PlanTabLock feature="whatsapp.broadcast" />
                    </button>
                    <button type="button" onClick={actions.reschedule} disabled={disabled} className={GHOST}>
                        <CalendarClock className="h-4 w-4" aria-hidden="true" />
                        {t("orders.bulk.reschedule")}
                        <PlanTabLock feature="orders.bulk" />
                    </button>
                    <button type="button" onClick={actions.archive} disabled={disabled} className={GHOST}>
                        <Archive className="h-4 w-4" aria-hidden="true" />
                        {t("orders.bulk.archive")}
                        <PlanTabLock feature="orders.bulk" />
                    </button>
                    <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-white/15" />
                    <button type="button" onClick={actions.remove} disabled={disabled} className={cn(GHOST, "text-rose-300 hover:bg-rose-500/20 hover:text-rose-200")}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {t("orders.bulk.delete")}
                        <PlanTabLock feature="orders.bulk" />
                    </button>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
