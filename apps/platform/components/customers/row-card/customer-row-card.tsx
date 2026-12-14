"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Tag, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { VALUE_META, RISK_META, isBlockedCustomer } from "@/lib/customer-reliability";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { CustomerQuickActions } from "@/components/customers/customer-quick-actions";
import { RowCardWho } from "./row-card-who";
import { RowCardOrders } from "./row-card-orders";
import { RowCardPlace } from "./row-card-place";
import { RowCardMoney } from "./row-card-money";
import { RowCardActions } from "./row-card-actions";

// Full height between the columns, as on the Orders card (Ali, alignment round C).
const DIVIDER = "w-px flex-shrink-0 self-stretch bg-(--card-border) dark:bg-white/5";

/** The strip down the card's left edge: the risk colour when shipping COD is unsafe or needs care, else the value tier's. */
function stripTone(customer: PaginatedCustomer): string {
    if (isBlockedCustomer(customer)) return RISK_META.blocked.dot;
    if (customer.risk_level === "high" || customer.risk_level === "caution") return RISK_META[customer.risk_level].dot;
    return VALUE_META[customer.value_tier].dot;
}

interface CustomerRowCardProps {
    customer: PaginatedCustomer;
    onOpen: () => void;
    onNewOrder: () => void;
    isSelected: boolean;
    onToggleSelect?: () => void;
}

/**
 * One customer as a wide card shaped like an order card on the Orders page
 * (Ali, 2026-12-14, concept A): who | how their orders went | where | spend |
 * since when, over the buttons tray. A click opens the customer's drawer.
 */
export function CustomerRowCard({ customer, onOpen, onNewOrder, isSelected, onToggleSelect }: CustomerRowCardProps) {
    const { t } = useLanguage();
    const { can } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_CUSTOMERS);
    const [quickOpen, setQuickOpen] = useState(false);
    const blocked = isBlockedCustomer(customer);

    return (
        <div
            data-customer-row-card=""
            onClick={onOpen}
            className={cn(
                "relative flex cursor-pointer items-center gap-5 overflow-hidden rounded-[20px] border border-(--card-border) py-4 pl-5 pr-4 transition-shadow",
                blocked ? "bg-rose-50/60 dark:bg-rose-500/5" : "bg-(--card-bg)",
                "shadow-[0_1px_2px_rgba(40,30,10,0.05),0_8px_24px_-12px_rgba(40,30,10,0.12)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.06),0_12px_28px_-12px_rgba(40,30,10,0.18)]",
                isSelected && "ring-2 ring-foreground",
            )}
        >
            <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[5px]", stripTone(customer))} />
            {onToggleSelect && (
                <input
                    type="checkbox"
                    checked={isSelected}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleSelect()}
                    aria-label={t("customers.bulk.select", "Select")}
                    className="h-4 w-4 flex-shrink-0 cursor-pointer rounded border-gray-300"
                />
            )}
            <RowCardWho customer={customer} />
            <div className={DIVIDER} />
            <RowCardOrders customer={customer} />
            <div className={DIVIDER} />
            <RowCardPlace customer={customer} />
            <RowCardMoney customer={customer} />
            <div className={DIVIDER} />
            <RowCardActions customer={customer} canEdit={canEdit} onQuick={() => setQuickOpen(true)} onNewOrder={onNewOrder} />

            {/* Tag or note: a panel over the card's right end, the same quick actions as the grid card */}
            <AnimatePresence>
                {quickOpen && (
                    <motion.div
                        initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }}
                        transition={{ duration: 0.15 }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute inset-y-0 right-0 z-20 w-[420px] max-w-full cursor-default overflow-y-auto border-l border-(--card-border) bg-(--card-bg) p-4"
                    >
                        <div className="mb-2.5 flex items-center justify-between">
                            <span className="inline-flex items-center gap-2 text-sm font-bold"><Tag className="h-4 w-4 text-muted-foreground" />{t("customers.quick.title")}</span>
                            <button
                                type="button"
                                onClick={() => setQuickOpen(false)}
                                className="-m-1 flex h-9 w-9 items-center justify-center rounded-lg border border-(--card-border) text-muted-foreground hover:bg-muted/40"
                                aria-label={t("common.close", "Close")}
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>
                        <CustomerQuickActions phone={customer.phone} />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
