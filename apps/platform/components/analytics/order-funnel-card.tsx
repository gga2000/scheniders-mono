"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    ListChecks,
    Package,
    ArrowRight,
    DollarSign,
    TrendingUp,
} from "lucide-react";
import { FunnelSummary } from "@/types/expense";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";

// Shared components
import { StatusBox } from "./shared/StatusBox";
import { FinancialMetricRow } from "./shared/FinancialMetricRow";
import { ExpandToggle } from "./shared/ExpandToggle";
import { CostBreakdownItem } from "./shared/CostBreakdownItem";
import { PrimaryResultCard } from "./shared/PrimaryResultCard";

interface OrderFunnelCardProps {
    funnel: FunnelSummary;
}

export function OrderFunnelCard({ funnel }: OrderFunnelCardProps) {
    const { t } = useLanguage();
    const [isExpanded, setIsExpanded] = useState(false);

    const {
        totalOrders,
        pendingCount,
        confirmedCount,
        inTransitCount,
        deliveredCount,
        confirmationRate,
        deliveryRate,
        totalRevenue,
        deliveredRevenue,
    } = funnel;

    const shareOfSales = (amount: number) => (totalRevenue > 0 ? (amount / totalRevenue) * 100 : 0);
    const isGoodConfirmationRate = confirmationRate >= 70;
    const isGoodDeliveryRate = deliveryRate >= 50;

    return (
        <div className="h-full p-6 bg-[var(--card-bg)] rounded-2xl border border-[var(--card-border)] backdrop-blur-sm">
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-lg shadow-teal-500/30">
                        <ListChecks className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="font-semibold text-foreground">{t("finadv.funnel.title")}</h3>
                        <p className="text-xs text-muted">{t("finadv.funnel.sub")}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--background)] border border-[var(--card-border)] text-muted text-sm font-medium">
                    <Package className="w-4 h-4" />
                    <span className="tabular-nums"><bdi>{t("finadv.orders", { count: totalOrders })}</bdi></span>
                </div>
            </div>

            {/* Status Grid - 4 columns */}
            <div className="grid grid-cols-4 gap-2 mb-5">
                <StatusBox
                    label={t("dashboard.mobile.pending")}
                    count={pendingCount}
                    total={totalOrders}
                    colorTheme="slate"
                    delay={0}
                />
                <StatusBox
                    label={t("dashboard.pipeline.confirmed")}
                    count={confirmedCount}
                    total={totalOrders}
                    colorTheme="amber"
                    delay={0.05}
                />
                <StatusBox
                    label={t("dashboard.pipeline.inTransit")}
                    count={inTransitCount}
                    total={totalOrders}
                    colorTheme="blue"
                    delay={0.1}
                />
                <StatusBox
                    label={t("dashboard.pipeline.delivered")}
                    count={deliveredCount}
                    total={totalOrders}
                    colorTheme="emerald"
                    delay={0.15}
                />
            </div>

            {/* Financial Flow (Always Visible) */}
            <div className="space-y-2 mb-4">
                <FinancialMetricRow
                    icon={DollarSign}
                    label={t("finadv.funnel.allSales")}
                    amount={totalRevenue}
                    colorTheme="blue"
                    subtitle={t("finadv.funnel.allSales.sub")}
                    delay={0.2}
                />
                <FinancialMetricRow
                    icon={DollarSign}
                    label={t("finadv.funnel.deliveredSales")}
                    amount={deliveredRevenue}
                    colorTheme="green"
                    subtitle={t("finadv.funnel.deliveredSales.sub")}
                    delay={0.25}
                />
            </div>

            {/* Conversion Rates (Always Visible) */}
            <div className="grid grid-cols-2 gap-3 mb-4">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3, duration: 0.3, ease: "easeOut" }}
                    className={cn(
                        "flex items-center justify-between p-3 rounded-xl border bg-[var(--card-bg)]",
                        isGoodConfirmationRate
                            ? "border-[var(--card-border)]"
                            : "border-rose-500/40"
                    )}
                >
                    <div className="flex items-center gap-2">
                        <TrendingUp
                            className={cn(
                                "w-4 h-4",
                                isGoodConfirmationRate ? "text-emerald-500" : "text-rose-500"
                            )}
                        />
                        <span className="text-sm font-medium text-foreground">{t("finadv.funnel.confirmRate")}</span>
                    </div>
                    <span
                        className={cn(
                            "font-semibold tabular-nums",
                            isGoodConfirmationRate
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                        )}
                    >
                        {confirmationRate.toFixed(1)}%
                    </span>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.35, duration: 0.3, ease: "easeOut" }}
                    className={cn(
                        "flex items-center justify-between p-3 rounded-xl border bg-[var(--card-bg)]",
                        isGoodDeliveryRate
                            ? "border-[var(--card-border)]"
                            : "border-rose-500/40"
                    )}
                >
                    <div className="flex items-center gap-2">
                        <TrendingUp
                            className={cn(
                                "w-4 h-4",
                                isGoodDeliveryRate ? "text-emerald-500" : "text-rose-500"
                            )}
                        />
                        <span className="text-sm font-medium text-foreground">{t("finadv.funnel.deliverRate")}</span>
                    </div>
                    <span
                        className={cn(
                            "font-semibold tabular-nums",
                            isGoodDeliveryRate
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                        )}
                    >
                        {deliveryRate.toFixed(1)}%
                    </span>
                </motion.div>
            </div>

            {/* Expand Toggle */}
            <ExpandToggle
                isExpanded={isExpanded}
                onToggle={() => setIsExpanded(!isExpanded)}
                label={t(isExpanded ? "finadv.funnel.hide" : "finadv.funnel.show")}
            />

            {/* Collapsible Details */}
            <AnimatePresence>
                {isExpanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                    >
                        <div className="space-y-1.5 pt-3 pb-2">
                            <CostBreakdownItem
                                label={t("finadv.funnel.notYet")}
                                amount={totalRevenue - deliveredRevenue}
                                percentage={shareOfSales(totalRevenue - deliveredRevenue)}
                                color="#94A3B8"
                            />
                            <CostBreakdownItem
                                label={t("finadv.funnel.deliveredSales")}
                                amount={deliveredRevenue}
                                percentage={shareOfSales(deliveredRevenue)}
                                color="#10B981"
                            />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Divider */}
            <div className="flex items-center justify-center py-3">
                <ArrowRight className="w-4 h-4 text-muted rotate-90" />
            </div>

            {/* Primary Result */}
            <PrimaryResultCard
                title={t("finadv.funnel.rate")}
                amount={deliveryRate}
                valueText={`${deliveryRate.toFixed(1)}%`}
                isPositive={isGoodDeliveryRate}
                description={t("finadv.funnel.rate.sub", { done: deliveredCount, total: totalOrders })}
            />
        </div>
    );
}
