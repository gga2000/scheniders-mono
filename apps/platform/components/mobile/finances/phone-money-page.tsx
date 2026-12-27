"use client";

import { Banknote, ChevronLeft, ChevronRight, Monitor, Receipt, Undo2, WifiOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { FINANCE_TABS, type FinanceTab } from "@/components/finances/summary/finance-tabs";
import { QuietLink } from "@/components/layout/quiet-link";
import { COMPUTER_FIELDS } from "@/components/mobile/shell/computer-fields";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { useFinancePeriod } from "@/hooks/use-finance-period";
import { useFinanceSummary } from "@/hooks/use-finance-summary";
import { useLanguage } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useHydrated } from "@/hooks/use-sidebar-collapsed";
import { FULL_MONEY_HREF } from "@/lib/finance/full-page";
import { startPlanOldestDay } from "@/lib/finance/period";
import { baghdadDayKey } from "@/lib/order-window";
import { cn } from "@/lib/utils";
import { MoneyFiguresOutline, MoneyOutline } from "./money-outline";
import { MONEY_ROW, MoneyGroup, MoneyPageFrame } from "./money-parts";
import { MoneyPeriod } from "./money-period";
import { MoneySummary } from "./money-summary";

const loading = () => <MoneyFiguresOutline />;
const ExpensesView = dynamic(() => import("@/components/finances/summary/expenses/expenses-view").then((m) => ({ default: m.ExpensesView })), { loading });
const SalariesTab = dynamic(() => import("@/components/salary/salaries-tab").then((m) => ({ default: m.SalariesTab })), { loading });
const ReturnsPanel = dynamic(() => import("@/components/finances/summary/returns-panel").then((m) => ({ default: m.ReturnsPanel })), { loading });

const PLACES = [
    { tab: "expenses", icon: Receipt },
    { tab: "salaries", icon: Banknote },
    { tab: "returns", icon: Undo2 },
] as const;

/**
 * Money on a phone: the profit of the chosen days, where the sales went and
 * where the money is. Expenses, salaries and returns are screens of their own
 * under it; the computer's page stays one tap away.
 */
export function PhoneMoneyPage() {
    // The period is kept in this browser, so it is known only once the page is awake.
    return useHydrated() ? <Money /> : <MoneyOutline />;
}

function Money() {
    const { t, language } = useLanguage();
    const router = useRouter();
    const asked = useSearchParams().get("tab");
    const tab = FINANCE_TABS.find((known) => known === asked) ?? "summary";
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;

    const oldestDay = usePlanFeature("finance.profit").allowed ? undefined : startPlanOldestDay();
    const { period, compareRange, dateRangeStrings, ...change } = useFinancePeriod("last30", oldestDay);
    const compareDays = useMemo(
        () => (compareRange ? { startDate: baghdadDayKey(compareRange.start), endDate: baghdadDayKey(compareRange.end) } : null),
        [compareRange],
    );
    const { current, previous } = useFinanceSummary(dateRangeStrings, compareDays);
    const openTab = (next: FinanceTab) => router.push(next === "summary" ? "/finances" : `/finances?tab=${next}`);

    return (
        <MoneyPageFrame>
            {tab !== "salaries" && <div className="mb-3"><MoneyPeriod period={period} oldestDay={oldestDay} applyPreset={change.applyPreset} setCustom={change.setCustom} setCompareMode={change.setCompareMode} /></div>}
            {tab === "summary" ? (
                <>
                    {current.data ? (
                        <div className={cn("transition-opacity", current.isPlaceholderData && "opacity-60")}><MoneySummary summary={current.data} previous={previous?.data ?? null} onOpenTab={openTab} /></div>
                    ) : current.isError ? (
                        <PhoneEmpty name="money-error" icon={WifiOff} title={t("fin.error.title")} action={{ label: t("fin.error.retry"), onClick: () => void current.refetch() }} alert />
                    ) : <MoneyFiguresOutline />}
                    <MoneyGroup title={t("phone.money.more")}>
                        {PLACES.map(({ tab: place, icon: Icon }) => (
                            <button key={place} type="button" onClick={() => openTab(place)} className={MONEY_ROW} data-testid={`phone-money-open-${place}`}>
                                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground/[0.06]"><Icon className="h-5 w-5" /></span>
                                <span className="flex min-w-0 flex-1 items-center gap-2 text-[17px] font-bold">{t(`fin.tab.${place}`)}{place === "salaries" && <PlanTabLock feature="payroll" />}</span>
                                <Chevron className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />
                            </button>
                        ))}
                        <QuietLink href={FULL_MONEY_HREF} className={MONEY_ROW}>
                            <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground/[0.06]"><Monitor className="h-5 w-5" /></span>
                            <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">{t("phone.money.full")}</span><span className="block text-[14px] text-(--foreground-muted)">{t("phone.money.fullHint")}</span></span>
                            <Chevron className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />
                        </QuietLink>
                    </MoneyGroup>
                </>
            ) : (
                <div className={COMPUTER_FIELDS}>
                    {tab === "expenses" && <ExpensesView period={period} comparePeriod={compareRange} dateRangeStrings={dateRangeStrings} />}
                    {tab === "salaries" && <SalariesTab />}
                    {tab === "returns" && <ReturnsPanel period={period} compareRange={compareRange} />}
                </div>
            )}
        </MoneyPageFrame>
    );
}
