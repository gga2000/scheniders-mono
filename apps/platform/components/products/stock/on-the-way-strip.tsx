"use client";

import { Fragment } from "react";
import { Truck } from "lucide-react";
import { PoActions } from "@/components/products/supplies/po-actions";
import { useLanguage } from "@/hooks/use-language";
import { arrivalDay, daysUntilDay, type OrderOnTheWay } from "@/lib/products/on-the-way";
import { cn } from "@/lib/utils";
import { useStockWords } from "./use-stock-words";

/** The orders still to arrive, each with its next step (it came, cancel it, send the draft). */
export function OnTheWayStrip({ orders, now }: { orders: readonly OrderOnTheWay[]; now: number }) {
    const { t, language } = useLanguage();
    const words = useStockWords();
    if (orders.length === 0) return null;
    const when = (order: OrderOnTheWay): string | null => {
        if (order.status === "draft") return t("stockTab.order.wayDraft");
        if (!order.expected) return null;
        const days = daysUntilDay(order.expected, now);
        if (days < 0) return t("stockTab.order.wayLate", { days: t("stockTab.days", { count: -days }) });
        return days === 0 ? t("stockTab.order.wayToday") : t("stockTab.order.wayDay", { day: arrivalDay(order.expected, now, language) });
    };
    return (
        <section className="rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-5" data-testid="stock-on-the-way">
            <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <Truck className="h-5 w-5" aria-hidden />
                {t("stockTab.order.way")}
            </h2>
            <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {orders.map((order) => {
                    const late = order.status !== "draft" && order.expected !== null && daysUntilDay(order.expected, now) < 0;
                    return (
                        <li key={order.id} className="flex flex-col rounded-2xl border border-[var(--card-border)] px-4 py-3">
                            <span className="flex items-baseline justify-between gap-3">
                                <bdi className="truncate text-base font-bold text-foreground">{order.supplier}</bdi>
                                <span className="shrink-0 text-xs tabular-nums text-muted">{order.number}</span>
                            </span>
                            <span dir="auto" className={cn("text-left text-sm font-bold", late ? "text-[#C81E32] dark:text-[#F87171]" : "text-foreground")}>
                                {when(order)}
                            </span>
                            <span dir="auto" className="mt-1 line-clamp-2 text-left text-sm text-muted">
                                {order.products.map((p, i) => (
                                    <Fragment key={p.id}>
                                        {i > 0 && (language === "ar" ? "، " : ", ")}
                                        <bdi>{p.name}</bdi> × <bdi>{words.count(p, p.pieces)}</bdi>
                                    </Fragment>
                                ))}
                            </span>
                            <span className="mt-auto">
                                <PoActions poId={order.id} poNumber={order.number} status={order.status} />
                            </span>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
