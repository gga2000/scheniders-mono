"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChartNoAxesColumn, Wand2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useBuilderOffers, useProductGroups } from "@/hooks/use-offer-builder";
import { useOfferCodes, usePartners } from "@/hooks/use-offer-codes";
import { useOfferResults } from "@/hooks/use-offer-results";
import { useOfferBumps, useOfferDeals } from "@/hooks/use-offers";
import { usePermission } from "@/hooks/use-permission";
import type { Partner } from "@/lib/offers/offer-codes";
import { RESULT_PERIODS, bestRow, dayBars, resultRows, type ResultPeriod } from "@/lib/offers/offer-results";
import { groupBumps } from "@/lib/offers/offers-view";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { CARD, PRIMARY_BTN, QUIET_BTN } from "../offers-ui";
import { BestOffer } from "./best-offer";
import { ResultDrawer } from "./result-drawer";
import { ResultsCompare } from "./results-compare";
import { ResultsHero } from "./results-hero";
import { ResultsTable } from "./results-table";
import { useResultFace } from "./use-result-face";

/** Until the creators load, and for a member who may not see them. */
const NO_PARTNERS: readonly Partner[] = [];

/**
 * Offer results («نتائج العروض»): what every offer, add-on and discount code
 * brought, counted by how the orders ended rather than when they were placed.
 * One card for all of them, the same orders beside the store's orders without
 * an offer, one line per offer, and a side window with one offer's orders.
 */
export function OfferResultsPage() {
    const { t } = useLanguage();
    const { can } = usePermission();
    const [period, setPeriod] = useState<ResultPeriod>(30);
    const [openKey, setOpenKey] = useState<string | null>(null);
    const [now] = useState(() => Date.now());

    const results = useOfferResults(period);
    const offers = useBuilderOffers();
    const groups = useProductGroups();
    const deals = useOfferDeals();
    const bumps = useOfferBumps();
    const codes = useOfferCodes();
    // Who a code belongs to is money talk: the codes page hides it the same way.
    const partners = usePartners({ enabled: can(PERMISSIONS.VIEW_FINANCIALS) });
    const faceOf = useResultFace(groups.data ?? [], partners.data ?? NO_PARTNERS);

    // Without the offers themselves every line would read as deleted, and
    // without the codes a batch would be a line per code. A shop that has no
    // use for its codes here does not wait for them.
    const usesCodes = (results.data?.sources.some((s) => s.kind === "code") || offers.data?.some((o) => o.access === "key")) ?? false;
    const parts = usesCodes ? [results, offers, deals, bumps, codes] : [results, offers, deals, bumps];
    const failed = parts.some((q) => q.isError);
    const rows = useMemo(
        () =>
            results.data && offers.data && deals.data && bumps.data && (codes.data || !usesCodes)
                ? resultRows(results.data, { offers: offers.data, deals: deals.data, bumps: groupBumps(bumps.data), codes: codes.data }, now)
                : null,
        [results.data, offers.data, deals.data, bumps.data, codes.data, usesCodes, now],
    );
    const best = rows ? bestRow(rows) : null;
    const opened = rows?.find((r) => r.key === openKey);
    const bars = results.data ? dayBars(results.data.daily.map((d) => ({ day: d.day, orders: d.with })), period, now) : [];

    return (
        <div className="bidi-text min-h-screen w-full px-6 pb-8 pt-4" data-testid="offer-results-page">
            <div className="flex w-full flex-col gap-6">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#EFFF00] text-[#121212] ring-1 ring-[#121212]/10" aria-hidden="true">
                            <ChartNoAxesColumn className="h-6 w-6" />
                        </span>
                        <div className="flex flex-col gap-1">
                            <h1 className="text-left text-[32px] font-black leading-tight tracking-[-0.03em] text-foreground">{t("offers.res.title")}</h1>
                            <p className="text-left text-sm text-muted" dir="auto">
                                {t("offers.res.subtitle")}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="inline-flex h-12 items-center gap-1 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 [--pick-bg:var(--ink)] dark:[--pick-bg:var(--primary)] [--pick-radius:12px]" role="group" data-slide-pick="" aria-label={t("offers.res.period")}>
                            {RESULT_PERIODS.map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    aria-pressed={period === p}
                                    onClick={() => setPeriod(p)}
                                    className={cn(
                                        "h-full rounded-xl px-4 text-sm font-bold",
                                        // Not bg-[var(--ink)]: globals.css paints those red in dark mode.
                                        period === p ? "bg-(--ink) text-white dark:bg-primary dark:text-primary-foreground" : "text-muted hover:text-foreground",
                                    )}
                                    data-testid={`offer-results-days-${p}`}
                                >
                                    <span dir="auto">{t(`offers.res.days.${p}`)}</span>
                                </button>
                            ))}
                        </div>
                        <Link href="/offers" className={cn(QUIET_BTN, "bg-[var(--card-bg)]")}>
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            {t("offers.res.back")}
                        </Link>
                    </div>
                </header>

                {failed ? (
                    <div className={cn(CARD, "flex items-center justify-between gap-4 p-6")} role="alert">
                        <p className="text-left text-sm font-semibold text-foreground">{t("offers.res.loadFailed")}</p>
                        <button type="button" className={QUIET_BTN} onClick={() => parts.forEach((q) => q.isError && void q.refetch())}>
                            {t("offers.res.retry")}
                        </button>
                    </div>
                ) : !rows || !results.data ? (
                    <div className="flex flex-col gap-6" aria-busy="true">
                        <div className={cn(CARD, "h-[300px] animate-pulse")} />
                        <div className={cn(CARD, "h-[180px] animate-pulse")} />
                        <div className={cn(CARD, "h-[320px] animate-pulse")} />
                    </div>
                ) : rows.length === 0 ? (
                    <div className={cn(CARD, "flex flex-col items-center gap-4 px-6 py-16 text-center")} data-testid="offer-results-empty">
                        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-[#EFFF00] text-[#121212]" aria-hidden="true">
                            <ChartNoAxesColumn className="h-7 w-7" />
                        </span>
                        <h2 className="text-xl font-black text-foreground">{t("offers.res.empty")}</h2>
                        <p className="text-sm text-muted">{t("offers.res.emptyHint")}</p>
                        <Link href="/offers/builder" className={PRIMARY_BTN}>
                            <Wand2 className="h-4 w-4" aria-hidden="true" />
                            {t("offers.res.make")}
                        </Link>
                    </div>
                ) : (
                    <div className={cn("flex flex-col gap-7 transition-opacity", results.isPlaceholderData && "opacity-50")} aria-busy={results.isPlaceholderData}>
                        <ResultsHero
                            group={results.data.groups.with}
                            bars={bars}
                            weekly={period === 365}
                            best={best && <BestOffer row={best} face={faceOf(best)} onOpen={() => setOpenKey(best.key)} />}
                        />
                        {results.data.groups.with.orders > 0 && <ResultsCompare groups={results.data.groups} seesCost={results.data.can_see_cost} />}
                        <ResultsTable rows={rows} bestKey={best?.key ?? null} faceOf={faceOf} seesCost={results.data.can_see_cost} onOpen={(r) => setOpenKey(r.key)} />
                    </div>
                )}
            </div>
            {opened && <ResultDrawer row={opened} face={faceOf(opened)} period={period} now={now} onClose={() => setOpenKey(null)} />}
        </div>
    );
}
