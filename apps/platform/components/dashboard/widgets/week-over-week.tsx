"use client";

import { WowMetric } from "@/lib/analytics/dashboard-calculations";
import { TrendingUp, TrendingDown, Minus, ArrowRight } from "lucide-react";
import { FinancialValue } from "@/components/ui/financial-value";
import { useLanguage } from "@/hooks/use-language";
import { formatSigned } from "@/lib/utils";

interface WeekOverWeekProps {
    metrics: WowMetric[];
}

// Map original English labels to i18n keys
const LABEL_KEYS: Record<string, string> = {
    'Orders': 'dashboard.wow.orders',
    'Delivery Rate': 'dashboard.wow.deliveryRate',
    'Revenue': 'dashboard.wow.revenue',
};

function DeltaPill({ delta, deltaPct, unit, isFinancial }: Pick<WowMetric, "delta" | "deltaPct" | "unit" | "isFinancial">) {
    const { t } = useLanguage();
    if (delta === null) return null;   // COR-D7: no data, so no comparison to show
    if (delta === 0) return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-muted-foreground">
            <Minus className="w-2.5 h-2.5" /> {t("dashboard.wow.same")}
        </span>
    );
    const up = delta > 0;
    // "pp" (percentage points) only makes sense for a percentage metric; the
    // Orders row was rendering counts as "+2pp" (COR-D7).
    const label = deltaPct !== null
        ? formatSigned(deltaPct, "%")
        : unit === '%'
            ? t("dashboard.wow.points", { n: formatSigned(delta), count: Math.abs(delta) })
            // No sales the week before: the change is the sum itself, so it hides with the other money.
            : isFinancial ? <FinancialValue amount={delta} format={formatSigned} hideToggle />
            : formatSigned(delta);
    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${up ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'}`}>
            {up ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
            <bdi>{label}</bdi>
        </span>
    );
}

export function WeekOverWeek({ metrics }: WeekOverWeekProps) {
    const { t } = useLanguage();

    return (
        <div className="pastel-card pastel-card-blue p-5 md:p-6 h-full flex flex-col">
            <div className="mb-4">
                <h3 className="text-sm font-bold text-blue-950">{t("dashboard.wow.title")}</h3>
                <p className="text-xs text-blue-900/75">{t("dashboard.wow.subtitle")}</p>
            </div>

            <div className="flex flex-col gap-4 flex-1 justify-center">
                {metrics.map((m) => {
                    const translatedLabel = LABEL_KEYS[m.label] ? t(LABEL_KEYS[m.label]) : m.label;
                    const fmtPlain = (n: number | null) =>
                        n === null ? '—' : m.unit === '%' ? `${n}%` : n.toLocaleString("en-US");

                    return (
                        <div key={m.label} className="flex items-center justify-between gap-3">
                            <div className="flex-1 min-w-0">
                                <p
                                    className="text-[10px] font-bold text-blue-900/75 uppercase tracking-wider mb-0.5"
                                    title={m.isFinancial ? t("dashboard.revenue.definition") : undefined}
                                >
                                    {translatedLabel}
                                    {/* A real space, not a margin: in an Arabic run the margin lands on the far side. */}
                                    {m.isFinancial && " "}
                                    {m.isFinancial && (
                                        <span className="normal-case font-normal text-blue-900/75">
                                            {t("dashboard.revenue.short")}
                                        </span>
                                    )}
                                </p>
                                <div className="flex items-center gap-2 flex-wrap">
                                    {m.isFinancial && m.current !== null
                                        ? <FinancialValue amount={m.current} className="text-xl font-bold text-blue-950 leading-none" iconSize={14} />
                                        : <span className="text-xl font-bold text-blue-950 leading-none">{fmtPlain(m.current)}</span>}
                                    <DeltaPill {...m} />
                                </div>
                                <div className="flex items-center gap-1 mt-1 text-[10px] text-blue-900/75">
                                    <span>{t("dashboard.wow.prev")}</span>
                                    {m.isFinancial && m.previous !== null
                                        ? <FinancialValue amount={m.previous} hideToggle className="text-[10px] text-blue-900/75" />
                                        : <span>{fmtPlain(m.previous)}</span>}
                                    <ArrowRight className="w-2.5 h-2.5" />
                                    {m.isFinancial && m.current !== null
                                        ? <FinancialValue amount={m.current} hideToggle className="text-[10px] text-blue-900/75" />
                                        : <span>{fmtPlain(m.current)}</span>}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
