"use client";

import { CalendarDays, MessageCircle, Phone, Plus, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { isBlockedCustomer } from "@/lib/customer-reliability";
import { formatBaghdadMonthYear, toIraqE164 } from "@/lib/customer-format";
import { WHATSAPP_TONE } from "@/components/customers/reliability-pill";

const TRAY_BUTTON = "flex h-[42px] min-w-[42px] items-center justify-center gap-1.5 rounded-[13px] px-2.5 text-sm font-bold whitespace-nowrap transition-colors";

/**
 * Right column of the wide customer card: since when they buy (the top line,
 * like the Orders card's) over the buttons tray: WhatsApp, call, tag or note,
 * and a new order for them. A blocked customer gets no new-order button.
 */
export function RowCardActions({
    customer, canEdit, onQuick, onNewOrder,
}: {
    customer: PaginatedCustomer;
    canEdit: boolean;
    onQuick: () => void;
    onNewOrder: () => void;
}) {
    const { t, language } = useLanguage();
    const e164 = toIraqE164(customer.phone);
    const blocked = isBlockedCustomer(customer);

    return (
        <div data-row-card-area="actions" className="flex flex-shrink-0 flex-col items-end gap-2 self-stretch justify-center">
            {customer.first_order_date && (
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[12px] font-semibold text-stone-600 whitespace-nowrap dark:bg-white/10 dark:text-white/70">
                    <CalendarDays className="h-3 w-3" aria-hidden />
                    {t("customers.details.customerSince")} {formatBaghdadMonthYear(customer.first_order_date, language)}
                </span>
            )}
            <div className="flex gap-[5px] rounded-[18px] border border-(--card-border) bg-stone-100/80 p-[5px] dark:bg-white/5">
                <a
                    href={`https://wa.me/${e164}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={cn(TRAY_BUTTON, WHATSAPP_TONE)}
                    aria-label={t("customers.actions.whatsapp")}
                    title={t("customers.actions.whatsapp")}
                >
                    <MessageCircle className="h-[18px] w-[18px]" />
                </a>
                <a
                    href={`tel:+${e164}`}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(TRAY_BUTTON, "bg-(--card-bg) text-foreground hover:bg-muted/40")}
                    aria-label={t("customers.actions.call")}
                    title={t("customers.actions.call")}
                >
                    <Phone className="h-[18px] w-[18px]" />
                </a>
                {canEdit && (
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onQuick(); }}
                        className={cn(TRAY_BUTTON, "text-foreground hover:bg-(--card-bg)")}
                        aria-label={t("customers.quick.title")}
                        title={t("customers.quick.title")}
                    >
                        <Tag className="h-[18px] w-[18px]" />
                    </button>
                )}
                {!blocked && (
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onNewOrder(); }}
                        className={cn(TRAY_BUTTON, "bg-blue-100 px-3.5 text-blue-800 hover:bg-blue-200 dark:bg-blue-500/20 dark:text-blue-200 dark:hover:bg-blue-500/30")}
                    >
                        <Plus className="h-[17px] w-[17px]" />
                        {t("customers.drawer.newOrder", "New order")}
                    </button>
                )}
            </div>
        </div>
    );
}
