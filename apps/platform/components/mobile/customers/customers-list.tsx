"use client";

import { Loader2, User } from "lucide-react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { useEffect } from "react";
import { governorateLabel } from "@scheniders/shared";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { monogram } from "@/lib/customer-format";
import { customerAccent, daysSince, relativeOrShortDate } from "@/lib/customer-reliability";
import { cn } from "@/lib/utils";

/** A row's height; every row is one line of name and one of place. */
export const CUSTOMER_ROW_PX = 80;
/** How many rows before the end the next ones are asked for. */
const NEAR_END = 8;

interface CustomersListProps {
    customers: PaginatedCustomer[];
    /** The value and risk colours are part of the shop's plan. */
    coloured: boolean;
    hasMore: boolean;
    loadingMore: boolean;
    onMore: () => void;
}

/** The phone's customers, one under the other in one field. */
export function CustomersList({ customers, coloured, hasMore, loadingMore, onMore }: CustomersListProps) {
    const { t } = useLanguage();
    const virtualizer = useWindowVirtualizer({ count: customers.length, estimateSize: () => CUSTOMER_ROW_PX, getItemKey: (index) => customers[index].phone, overscan: 8 });
    const rows = virtualizer.getVirtualItems();
    const last = rows.at(-1)?.index ?? 0;
    useEffect(() => {
        if (hasMore && !loadingMore && last >= customers.length - NEAR_END) onMore();
    }, [hasMore, loadingMore, last, customers.length, onMore]);

    return (
        <>
            <ul className="relative overflow-hidden rounded-[24px] bg-(--card-bg)" style={{ height: virtualizer.getTotalSize() }}>
                {rows.map(({ key, index, start }) => (
                    <li key={key} className={cn("absolute left-0 top-0 w-full", index > 0 && "border-t border-(--card-border)/60")} style={{ height: CUSTOMER_ROW_PX, transform: `translateY(${start}px)` }}>
                        <CustomerRow customer={customers[index]} coloured={coloured} />
                    </li>
                ))}
            </ul>
            {loadingMore && <p role="status" className="grid h-16 place-items-center text-(--foreground-muted)"><Loader2 className="h-6 w-6 animate-spin" aria-label={t("common.loading")} /></p>}
        </>
    );
}

function CustomerRow({ customer, coloured }: { customer: PaginatedCustomer; coloured: boolean }) {
    const { t, language } = useLanguage();
    const { risk_level: risk, value_tier: tier } = customer;
    const days = daysSince(customer.last_order_date);
    const place = (customer.governorate && governorateLabel(customer.governorate, language)) || customer.governorate || customer.city;
    // A blocked customer is said on every plan; the rest of the marks come with customer insights.
    const warn = risk === "blocked" || (coloured && risk !== "clean");
    const accent = coloured || risk === "blocked" ? customerAccent(tier, risk) : null;
    return (
        <QuietLink href={`/customers/${encodeURIComponent(customer.phone)}`} className="flex h-full items-center gap-3 px-3 active:bg-foreground/[0.04]">
            <span className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-[19px] font-extrabold", accent ? cn(accent.surfaceBg, accent.surfaceText) : "bg-foreground/[0.06] text-foreground")}>
                {customer.has_name ? monogram(customer.name) : <User className="h-6 w-6" aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">
                <span dir="auto" className="text-page-side block truncate text-[17px] font-bold leading-snug text-foreground">{customer.name}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[14px] font-medium text-(--foreground-muted)">
                    {warn && <b className={cn("shrink-0 font-bold", risk === "caution" ? "text-amber-700 dark:text-amber-300" : "text-red-700 dark:text-red-300")}>{t(`customers.risk.${risk}`)}</b>}
                    {warn && <span aria-hidden="true">·</span>}
                    <span className="truncate">{[place, days !== null && relativeOrShortDate(customer.last_order_date, days, language, t)].filter(Boolean).join(" · ")}</span>
                </span>
            </span>
            <span className="grid min-w-14 shrink-0 justify-items-center gap-1 rounded-2xl bg-foreground/[0.05] px-2.5 py-2.5">
                <span className="text-[20px] font-extrabold leading-none tabular-nums text-foreground">{customer.total_orders.toLocaleString("en-US")}</span>
                <span className="text-[12px] font-bold leading-none text-(--foreground-muted)">{t("phone.customer.orders", { count: customer.total_orders })}</span>
            </span>
        </QuietLink>
    );
}
