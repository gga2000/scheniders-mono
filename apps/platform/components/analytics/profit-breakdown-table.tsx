"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    ChevronDown,
    ChevronUp,
    Package,
    Truck,
    Box,
    Droplet,
    Candy,
    FlaskConical,
    TrendingUp,
    TrendingDown,
} from "lucide-react";
import { OrderCostBreakdown } from "@/types/expense";
import { formatIQD } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";

/** The header and every order share these columns. The first ones never shrink into each other: a long order number stays clear of the name. */
const COLUMNS =
    "grid grid-cols-[minmax(6.25rem,1fr)_minmax(6.5rem,3fr)_minmax(6rem,2fr)_minmax(6rem,2fr)_minmax(6.75rem,2fr)_minmax(3.25rem,2fr)] gap-2 px-4";

interface ProfitBreakdownTableProps {
    breakdowns: OrderCostBreakdown[];
    maxRows?: number;
}

export function ProfitBreakdownTable({ breakdowns, maxRows = 10 }: ProfitBreakdownTableProps) {
    const { t, language } = useLanguage();
    const dateLocale = language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
    const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
    const [showAll, setShowAll] = useState(false);

    const displayedRows = showAll ? breakdowns : breakdowns.slice(0, maxRows);

    const toggleRow = (orderId: string) => {
        setExpandedRows(prev => {
            const next = new Set(prev);
            if (next.has(orderId)) {
                next.delete(orderId);
            } else {
                next.add(orderId);
            }
            return next;
        });
    };

    if (breakdowns.length === 0) {
        return (
            <div className="text-center py-12 text-muted">
                <Package className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>{t("finadv.table.empty")}</p>
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <div className="overflow-x-auto">
                <div className="min-w-[39rem] space-y-2">
                    {/* Header */}
                    <div className={cn(COLUMNS, "py-2 text-xs font-semibold text-muted uppercase tracking-wider")}>
                        <div>#</div>
                        <div>{t("finadv.table.customer")}</div>
                        <div className="text-right">{t("finadv.sales")}</div>
                        <div className="text-right">{t("finadv.table.cost")}</div>
                        <div className="text-right">{t("finadv.table.profit")}</div>
                        <div className="text-right">{t("finadv.table.marginCol")}</div>
                    </div>

                    {/* Rows */}
                    {displayedRows.map((order, index) => {
                        const isExpanded = expandedRows.has(order.orderId);
                        const isProfitable = order.grossProfit >= 0;

                        return (
                            <div key={order.orderId} className="bg-[var(--card-bg)] rounded-xl border border-[var(--card-border)] overflow-hidden">
                                {/* Main Row */}
                                <button
                                    onClick={() => toggleRow(order.orderId)}
                                    aria-expanded={isExpanded}
                                    className={cn(COLUMNS, "w-full items-center whitespace-nowrap py-3 tabular-nums hover:bg-[var(--background)] transition-colors")}
                                >
                                    <div className="flex items-center gap-1">
                                        <motion.div
                                            animate={{ rotate: isExpanded ? 180 : 0 }}
                                            transition={{ duration: 0.2 }}
                                        >
                                            <ChevronDown className="w-4 h-4 text-muted" />
                                        </motion.div>
                                        <span className="text-xs text-muted">
                                            #{order.orderNumber || index + 1}
                                        </span>
                                    </div>
                                    <div className="min-w-0 text-left">
                                        <p className="font-medium text-foreground truncate">
                                            {order.customerName}
                                        </p>
                                        <p className="text-xs text-muted">
                                            <bdi>{new Date(order.orderDate).toLocaleDateString(dateLocale)}</bdi>
                                        </p>
                                    </div>
                                    <div className="text-right font-semibold text-foreground">
                                        {formatIQD(order.revenue)}
                                    </div>
                                    <div className="text-right text-rose-600 dark:text-rose-400 font-medium">
                                        {formatIQD(order.totalCost)}
                                    </div>
                                    <div className={cn(
                                        "text-right font-bold flex items-center justify-end gap-1",
                                        isProfitable ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                    )}>
                                        {isProfitable ? (
                                            <TrendingUp className="w-3 h-3" />
                                        ) : (
                                            <TrendingDown className="w-3 h-3" />
                                        )}
                                        {formatIQD(order.grossProfit)}
                                    </div>
                                    <div className={cn(
                                        "text-right font-semibold",
                                        isProfitable ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                    )}>
                                        {order.profitMargin.toFixed(1)}%
                                    </div>
                                </button>

                                {/* Expanded Details */}
                                <AnimatePresence>
                                    {isExpanded && (
                                        <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: "auto", opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            transition={{ duration: 0.2 }}
                                            className="overflow-hidden"
                                        >
                                            <div className="px-4 pb-4 pt-2 bg-[var(--background)] border-t border-[var(--card-border)]">
                                                <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
                                                    {t("finadv.costs.title")}
                                                </p>
                                                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                                                    <CostItem
                                                        icon={Package}
                                                        label={t("finadv.cost.product")}
                                                        value={order.productCost}
                                                        color="amber"
                                                    />
                                                    <CostItem
                                                        icon={Truck}
                                                        label={t("finadv.cost.delivery")}
                                                        value={order.deliveryCost}
                                                        color="indigo"
                                                    />
                                                    <CostItem
                                                        icon={Box}
                                                        label={t("finadv.cost.packaging")}
                                                        value={order.packagingCost}
                                                        color="violet"
                                                        subtitle={t("finadv.table.bags", { count: order.itemCount })}
                                                    />
                                                    <CostItem
                                                        icon={FlaskConical}
                                                        label={t("finadv.cost.vials")}
                                                        value={order.vialCost}
                                                        color="cyan"
                                                        subtitle={t("finadv.table.vials", { count: order.uniqueProductCount })}
                                                    />
                                                    <CostItem
                                                        icon={Droplet}
                                                        label={t("finadv.cost.samplePerfume")}
                                                        value={order.samplePerfumeCost}
                                                        color="pink"
                                                        subtitle={t("finadv.table.ml", { n: order.uniqueProductCount })}
                                                    />
                                                    <CostItem
                                                        icon={Candy}
                                                        label={t("finadv.cost.sweets")}
                                                        value={order.sweetsCost}
                                                        color="orange"
                                                    />
                                                </div>
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Show More Button */}
            {breakdowns.length > maxRows && (
                <button
                    onClick={() => setShowAll(!showAll)}
                    className="w-full py-3 text-sm font-medium text-muted hover:text-foreground transition-colors flex items-center justify-center gap-2"
                >
                    {showAll ? (
                        <>
                            <ChevronUp className="w-4 h-4" />
                            {t("finadv.table.less")}
                        </>
                    ) : (
                        <>
                            <ChevronDown className="w-4 h-4" />
                            <bdi>{t("finadv.table.all", { count: breakdowns.length })}</bdi>
                        </>
                    )}
                </button>
            )}
        </div>
    );
}

interface CostItemProps {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value: number;
    color: 'amber' | 'indigo' | 'violet' | 'cyan' | 'pink' | 'orange';
    subtitle?: string;
}

function CostItem({ icon: Icon, label, value, color, subtitle }: CostItemProps) {
    const colorClasses = {
        amber: "bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400",
        indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/20 dark:text-indigo-400",
        violet: "bg-violet-50 text-violet-700 dark:bg-violet-900/20 dark:text-violet-400",
        cyan: "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/20 dark:text-cyan-400",
        pink: "bg-pink-50 text-pink-700 dark:bg-pink-900/20 dark:text-pink-400",
        orange: "bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400",
    };

    return (
        <div className={cn("p-3 rounded-xl", colorClasses[color])}>
            <div className="flex items-center gap-2 mb-1">
                <Icon className="w-4 h-4" />
                <span className="text-xs font-medium">{label}</span>
            </div>
            <p className="text-lg font-bold">{formatIQD(value)}</p>
            {subtitle && <p className="text-xs opacity-75"><bdi>{subtitle}</bdi></p>}
        </div>
    );
}
