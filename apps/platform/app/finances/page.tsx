"use client";

import { Suspense, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, SlidersHorizontal } from "lucide-react";
import { PageSkeleton } from "@scheniders/ui/skeletons";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useFinancePeriod } from "@/hooks/use-finance-period";
import { useFinanceSummary } from "@/hooks/use-finance-summary";
import { useHydrated } from "@/hooks/use-sidebar-collapsed";
import { useSellsWholesale, useTenant } from "@/hooks/use-tenant";
import { useTenantHasOrders } from "@/hooks/use-tenant-has-orders";
import { FinancesFirstRunPreview } from "@/components/first-run/previews-on-demand";
import { baghdadDayKey, toBaghdadDayKey } from "@/lib/order-window";
import { summaryCsvTable } from "@/lib/finance/summary-export";
import { PeriodPicker } from "@/components/finances/hub/period-picker";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { startPlanOldestDay } from "@/lib/finance/period";
import { FINANCE_TABS, FinanceTabs, type FinanceTab } from "@/components/finances/summary/finance-tabs";
import { SummaryView } from "@/components/finances/summary/summary-view";

const tabLoading = () => <div className="h-[400px] animate-pulse rounded-2xl bg-[var(--card-bg)]" />;

// Every tab but the first is loaded when it is opened.
const ExpensesView = dynamic(
    () => import("@/components/finances/summary/expenses/expenses-view").then((m) => ({ default: m.ExpensesView })),
    { loading: tabLoading },
);
const SalariesTab = dynamic(
    () => import("@/components/salary/salaries-tab").then((m) => ({ default: m.SalariesTab })),
    { loading: tabLoading },
);
const ReturnsPanel = dynamic(
    () => import("@/components/finances/summary/returns-panel").then((m) => ({ default: m.ReturnsPanel })),
    { loading: tabLoading },
);

// Only for a store that sells to shops too.
const WholesaleCard = dynamic(
    () => import("@/components/finances/summary/wholesale-card").then((m) => ({ default: m.WholesaleCard })),
    { ssr: false },
);

function isFinanceTab(value: string | null | undefined): value is FinanceTab {
    return FINANCE_TABS.some((tab) => tab === value);
}

/**
 * The Finances page: the Summary built on get_finance_summary, then Expenses,
 * Salaries and Returns, all four over the same period. The old, fuller page
 * stays one click away at /finances/advanced.
 */
export default function FinancesPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[var(--background)]"><PageSkeleton /></div>}>
            <FinancesContent />
        </Suspense>
    );
}

function FinancesContent() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const searchParams = useSearchParams();
    const rawTab = searchParams?.get("tab");
    const activeTab: FinanceTab = isFinanceTab(rawTab) ? rawTab : "summary";

    // The period is restored from this browser's storage, so the page renders once it has mounted.
    const mounted = useHydrated();
    // No order yet: the numbers below are all zero, so show what they become.
    const hasAnyOrder = useTenantHasOrders();

    // Start sees this month (finance.profit); Team sees every month and comparisons.
    const profit = usePlanFeature("finance.profit");
    const oldestDay = profit.allowed ? undefined : startPlanOldestDay();
    const { period, compareRange, dateRangeStrings, applyPreset, setCustom, setCompareMode } = useFinancePeriod("last30", oldestDay);
    const compareDays = useMemo(
        () => (compareRange ? { startDate: baghdadDayKey(compareRange.start), endDate: baghdadDayKey(compareRange.end) } : null),
        [compareRange],
    );
    const { current, previous } = useFinanceSummary(dateRangeStrings, compareDays);
    const { data: tenant } = useTenant();
    const shopStartDay = toBaghdadDayKey(tenant?.created_at);
    const sellsWholesale = useSellsWholesale();

    const openTab = (tab: FinanceTab) => {
        router.push(tab === "summary" ? "/finances" : `/finances?tab=${tab}`, { scroll: false });
    };

    const summary = current.data;
    const exportCsv = async () => {
        if (!summary) return;
        const { downloadCsv } = await import("@/lib/export-utils");
        const { headers, rows } = summaryCsvTable(summary, (key) => t(key));
        downloadCsv(headers, rows, `finances_${summary.from}_to_${summary.to}`);
    };

    if (!mounted) {
        return <div className="min-h-screen bg-[var(--background)]"><PageSkeleton /></div>;
    }

    return (
        <div className="min-h-screen bg-[var(--background)] pb-16">
            <div className="mx-auto max-w-[1480px] space-y-5 px-4 pt-6 max-md:space-y-4 max-md:pt-1 md:px-6 lg:px-8">
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em] text-foreground max-md:hidden">{t("fin.title")}</h1>
                        <p className="mt-1 text-left text-[14px] text-muted" dir={dir}>{t("fin.subtitle")}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/finances/advanced"
                            className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400"
                            data-testid="finance-advanced"
                        >
                            <SlidersHorizontal className="size-4" aria-hidden="true" />
                            {t("fin.advanced")}
                        </Link>
                        <PeriodPicker
                            period={period}
                            onApplyPreset={applyPreset}
                            onApplyCustom={setCustom}
                            onChangeCompareMode={setCompareMode}
                            oldestDay={oldestDay}
                        />
                        {activeTab === "summary" && (
                            <button
                                type="button"
                                onClick={() => void exportCsv()}
                                disabled={!summary}
                                className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400 disabled:opacity-50"
                                data-testid="finance-export"
                            >
                                <Download className="size-4" aria-hidden="true" />
                                {t("fin.export")}
                            </button>
                        )}
                    </div>
                </header>

                {hasAnyOrder === false && <FinancesFirstRunPreview />}

                <FinanceTabs active={activeTab} onChange={openTab} />

                {activeTab === "summary" && (
                    <SummaryView
                        current={current} previous={previous} onOpenTab={openTab} shopStartDay={shopStartDay}
                        beside={sellsWholesale && <WholesaleCard from={dateRangeStrings.startDate} to={dateRangeStrings.endDate} />}
                    />
                )}
                {activeTab === "expenses" && (
                    <ExpensesView period={period} comparePeriod={compareRange} dateRangeStrings={dateRangeStrings} />
                )}
                {activeTab === "salaries" && <SalariesTab />}
                {activeTab === "returns" && <ReturnsPanel period={period} compareRange={compareRange} />}
            </div>
        </div>
    );
}
