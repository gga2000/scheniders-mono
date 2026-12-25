"use client";

import { useEffect, useState } from "react";
import type { RecentOrderDisplayRow } from "@/lib/analytics/dashboard-metrics-schema";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { FinancialValue } from "@/components/ui/financial-value";
import { Activity } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/customer-format";
import { formatTime, getOrderAge, getStatusBadgeStyle } from "@/lib/order-format-utils";
import { getOrderStatusLabel } from "@/lib/order-status-labels";
import type { OrderStatus } from "@/lib/supabase";

interface RecentOrdersFeedProps {
    /**
     * ARCH-D3: the seven fields the feed renders, which is all the RPC sends.
     * Full `Order` objects from the client fallback engine satisfy this too.
     */
    orders: RecentOrderDisplayRow[];
    /**
     * When the metrics behind this feed were last fetched (TanStack `dataUpdatedAt`).
     * The header used to show an unconditional pulsing "Live" on data that refreshes
     * at most every couple of minutes (ENG-D2) — undated numbers on a dashboard are
     * an honesty failure, so show the real age instead.
     */
    updatedAt?: number;
    onOrderClick?: (order: RecentOrderDisplayRow) => void;
}

export function RecentOrdersFeed({ orders, updatedAt, onOrderClick }: RecentOrdersFeedProps) {
    const { t, language } = useLanguage();
    const timeAgo = (dateStr: string) => getOrderAge(dateStr, language);
    // Re-render on a timer so the stamp ages visibly rather than freezing.
    const [, setTick] = useState(0);
    useEffect(() => {
        const id = setInterval(() => setTick(n => n + 1), 15_000);
        return () => clearInterval(id);
    }, []);
    const freshness = updatedAt ? timeAgo(new Date(updatedAt).toISOString()) : null;

    return (
        <div className="pastel-card p-5 md:p-6 h-full flex flex-col">
            <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-[var(--pastel-blue)]/40 dark:bg-[var(--pastel-blue)]/15 flex items-center justify-center">
                    <Activity className="w-4 h-4 text-blue-700" />
                </div>
                <div>
                    <h3 className="text-sm font-bold text-foreground">{t("dashboard.recent.title")}</h3>
                    <p className="text-xs text-muted">{t("dashboard.recent.lastOrders", { count: orders.length })}</p>
                </div>
                <div className="ml-auto flex items-center gap-1.5" title={updatedAt ? `${formatBaghdadDate(new Date(updatedAt).toISOString(), language)} ${formatTime(new Date(updatedAt), language)}` : undefined}>
                    <span className="w-2 h-2 rounded-full bg-green-400" />
                    <span className="text-[10px] text-muted">
                        {freshness
                            ? t("dashboard.recent.updated", { ago: freshness })
                            : t("dashboard.recent.live")}
                    </span>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 -mx-1 px-1">
                {orders.map((order) => {
                    const items = mergeOrderItems(order.items);
                    const firstItem = items[0];
                    const productName = firstItem
                        ? firstItem.name + (items.length > 1 ? ` +${items.length - 1}` : '')
                        : '—';

                    return (
                        <div
                            key={order.id}
                            className="flex items-center gap-3 py-2.5 px-2 rounded-xl hover:bg-[var(--background)] transition-colors cursor-pointer group"
                            onClick={() => onOrderClick?.(order)}
                        >
                            {/* Status badge */}
                            <span className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold ring-0! shadow-none! ${getStatusBadgeStyle(order.status as OrderStatus)}`}>
                                {getOrderStatusLabel(order.status as OrderStatus, language)}
                            </span>

                            {/* Customer + Product */}
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate">{order.customer_name}</p>
                                <p className="text-[10px] text-muted truncate">{productName}</p>
                            </div>

                            {/* City */}
                            {order.city && (
                                <span className="text-[10px] text-muted shrink-0 hidden sm:block">{order.city}</span>
                            )}

                            {/* Price — masked until revealed (per-row eye on hover) */}
                            <FinancialValue
                                amount={order.price}
                                className="text-xs font-bold text-foreground"
                                iconSize={12}
                            />

                            {/* Time */}
                            <span className="text-[10px] text-muted shrink-0 tabular-nums">
                                {timeAgo(order.created_at)}
                            </span>
                        </div>
                    );
                })}

                {orders.length === 0 && (
                    <div className="flex items-center justify-center h-24 text-muted text-sm">
                        {t("dashboard.recent.noOrders")}
                    </div>
                )}
            </div>
        </div>
    );
}
