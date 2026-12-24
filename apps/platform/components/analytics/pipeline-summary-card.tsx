"use client";

import { motion } from "framer-motion";
import {
    Package,
    ArrowRight,
    Target,
    DollarSign,
    Minus,
} from "lucide-react";
import { PipelineSummary } from "@/types/expense";
import { formatIQD } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";

// Shared components
import { StatusBox } from "./shared/StatusBox";
import { FinancialMetricRow } from "./shared/FinancialMetricRow";
import { ExpandableCostsSection } from "./shared/ExpandableCostsSection";
import { PrimaryResultCard } from "./shared/PrimaryResultCard";

interface PipelineSummaryCardProps {
    pipeline: PipelineSummary;
}

export function PipelineSummaryCard({ pipeline }: PipelineSummaryCardProps) {
    const { t } = useLanguage();
    const {
        orderCount,
        confirmedCount,
        inTransitCount,
        potentialRevenue,
        projectedProfit,
        projectedProfitMargin,
        estimatedCosts,
        costParts,
    } = pipeline;

    const revenueAfterDelivery = potentialRevenue - costParts.delivery;
    // estimatedCosts already includes delivery, so gross profit = revenue - all costs
    const estimatedGrossProfit = potentialRevenue - estimatedCosts;
    const isProjectedProfitable = projectedProfit >= 0;
    const share = (amount: number) => (potentialRevenue > 0 ? (amount / potentialRevenue) * 100 : 0);

    const costs = [
        { label: t("finadv.cost.product"), amount: costParts.product, color: "#F59E0B" },
        { label: t("finadv.cost.delivery"), amount: costParts.delivery, color: "#3B82F6" },
        { label: t("finadv.cost.packaging"), amount: costParts.packaging, color: "#8B5CF6" },
        { label: t("finadv.cost.samplesSweets"), amount: costParts.extras, color: "#94A3B8" },
    ].map((cost) => ({ ...cost, percentage: share(cost.amount) }));

    return (
        <div className="h-full p-6 bg-[var(--card-bg)] rounded-2xl border border-[var(--card-border)] backdrop-blur-sm">
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
                        <Target className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="font-semibold text-foreground">{t("finadv.pipe.title")}</h3>
                        <p className="text-xs text-muted">{t("finadv.pipe.sub")}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--background)] border border-[var(--card-border)] text-muted text-sm font-medium">
                    <Package className="w-4 h-4" />
                    <span className="tabular-nums"><bdi>{t("finadv.orders", { count: orderCount })}</bdi></span>
                </div>
            </div>

            {/* Status Grid */}
            <div className="grid grid-cols-2 gap-3 mb-5">
                <StatusBox
                    label={t("dashboard.pipeline.confirmed")}
                    count={confirmedCount}
                    total={orderCount}
                    colorTheme="amber"
                    delay={0}
                />
                <StatusBox
                    label={t("dashboard.pipeline.inTransit")}
                    count={inTransitCount}
                    total={orderCount}
                    colorTheme="blue"
                    delay={0.05}
                />
            </div>

            {/* Financial Flow */}
            <div className="space-y-2.5 mb-4">
                {/* Potential Revenue */}
                <FinancialMetricRow
                    icon={DollarSign}
                    label={t("finadv.pipe.sales")}
                    amount={potentialRevenue}
                    colorTheme="blue"
                    subtitle={t("finadv.pipe.ifAll")}
                    delay={0.1}
                />

                {/* Revenue After Delivery */}
                <FinancialMetricRow
                    icon={Minus}
                    label={t("finadv.afterDelivery")}
                    amount={revenueAfterDelivery}
                    colorTheme="amber"
                    subtitle={t("finadv.minusDelivery", { amount: formatIQD(costParts.delivery) })}
                    delay={0.12}
                />

                {/* Expandable Total Costs */}
                <ExpandableCostsSection totalCosts={estimatedCosts} costs={costs} delay={0.15} />

                {/* Projected Gross Profit */}
                <FinancialMetricRow
                    icon={DollarSign}
                    label={t("finadv.pipe.gross")}
                    amount={estimatedGrossProfit}
                    colorTheme={estimatedGrossProfit >= 0 ? "emerald" : "rose"}
                    subtitle={t("finadv.afterOps")}
                    showPercentage
                    percentageValue={share(estimatedGrossProfit)}
                    delay={0.2}
                />
            </div>

            {/* Divider */}
            <div className="flex items-center justify-center py-3">
                <ArrowRight className="w-4 h-4 text-muted rotate-90" />
            </div>

            {/* Primary Result */}
            <PrimaryResultCard
                title={t("finadv.pipe.net")}
                amount={projectedProfit}
                margin={projectedProfitMargin}
                isPositive={isProjectedProfitable}
                description={t("finadv.pipe.ifAll")}
            />
        </div>
    );
}
