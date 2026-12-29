"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CircleCheck, Hourglass, Scale, TrendingUp } from "lucide-react";
import { analyzePriceTest, type PriceTestAnalysis, type PriceTestArmResult } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { usePriceTestReport, usePriceTests } from "@/hooks/use-price-tests";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { storePrice } from "@/lib/offers/offers-view";
import { PERMISSIONS } from "@/lib/permissions";
import { cn, formatCount, formatIQD } from "@/lib/utils";
import { CARD, Pill, ProductThumb } from "./offers-ui";
import { PriceTestAnswer } from "./price-test-answer";

/**
 * Price test («اختبار السعر»): one product sold at two or more prices at the
 * same time, each shopper kept on one price. The page shows each price's
 * profit per 100 visitors — not its orders — and calls a winner only when
 * the leader is 95% sure to earn more (rules in @scheniders/shared
 * price-test). Money: system.financials.view.
 */
export function PriceTestPage() {
    const { t } = useLanguage();
    const { can } = usePermission();
    const canSeeMoney = can(PERMISSIONS.VIEW_FINANCIALS);
    const tests = usePriceTests({ enabled: canSeeMoney });
    const [picked, setPicked] = useState<string | null>(null);
    const testId = picked ?? tests.data?.[0]?.id ?? null;
    const report = usePriceTestReport(canSeeMoney ? testId : null);
    const { products } = useProductsCrud();
    const test = tests.data?.find((x) => x.id === testId) ?? null;
    const product = test ? products.find((p) => p.id === test.product_id) : undefined;
    const analysis = useMemo(
        () => (report.data ? analyzePriceTest(report.data, new Date()) : null),
        [report.data],
    );

    return (
        <div className="bidi-text min-h-screen p-6 md:p-8" data-testid="price-test-page">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-5">
                <header className="flex flex-col gap-1">
                    <Link href="/offers" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted hover:text-foreground">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {t("offers.title")}
                    </Link>
                    <div className="flex items-center gap-3">
                        {product && <ProductThumb src={product.image_url} size={44} />}
                        <h1 dir="auto" className="text-left text-3xl font-bold tracking-tight text-foreground">
                            {product ? t("priceTest.titleFor", { name: product.name }) : t("priceTest.title")}
                        </h1>
                    </div>
                    <p className="text-left text-sm text-muted" dir="auto">
                        {t("priceTest.subtitle")}
                    </p>
                </header>

                {!canSeeMoney ? (
                    <Note>{t("priceTest.noAccess")}</Note>
                ) : tests.isError || report.isError ? (
                    <Note>{t("priceTest.loadFailed")}</Note>
                ) : tests.isSuccess && tests.data.length === 0 ? (
                    <Note>{t("priceTest.none")}</Note>
                ) : !analysis || !report.data ? (
                    <div className={cn(CARD, "h-64 animate-pulse")} />
                ) : (
                    <>
                        {tests.data && tests.data.length > 1 && (
                            <div className="flex flex-wrap gap-2">
                                {tests.data.map((x) => (
                                    <button
                                        key={x.id}
                                        type="button"
                                        onClick={() => setPicked(x.id)}
                                        className={cn(
                                            "rounded-full border px-3 py-1 text-sm",
                                            x.id === testId ? "border-[var(--ink)] font-semibold" : "border-[var(--card-border)] text-muted",
                                        )}
                                    >
                                        {x.name}
                                        {x.status === "stopped" ? ` · ${t("priceTest.stopped")}` : ""}
                                    </button>
                                ))}
                            </div>
                        )}
                        {test?.status === "stopped" && test.stopped_at && (
                            <PriceTestAnswer analysis={analysis} priceNow={product ? storePrice(product) : null} stoppedAt={test.stopped_at} />
                        )}
                        <Verdict analysis={analysis} running={report.data.test.status === "running"} />
                        <div
                            className="grid gap-4"
                            style={{ gridTemplateColumns: `repeat(${analysis.arms.length}, minmax(0, 1fr))` }}
                        >
                            {analysis.arms.map((arm) => (
                                <ArmCard key={arm.id} arm={arm} analysis={analysis} />
                            ))}
                        </div>
                        <p className="text-left text-xs leading-6 text-muted" dir="auto">
                            {t("priceTest.howCounted", {
                                courier: formatIQD(report.data.test.courier_fee_iqd),
                                deliver: Math.round(report.data.odds.deliver * 100),
                                ship: Math.round(report.data.odds.ship * 100),
                            })}
                        </p>
                    </>
                )}
            </div>
        </div>
    );
}

function Note({ children }: { children: React.ReactNode }) {
    return (
        <div className={cn(CARD, "p-6 text-left text-sm text-muted")} dir="auto">
            {children}
        </div>
    );
}

function priceOf(analysis: PriceTestAnalysis, armId: string): number {
    return analysis.arms.find((a) => a.id === armId)?.price ?? 0;
}

function Verdict({ analysis, running }: { analysis: PriceTestAnalysis; running: boolean }) {
    const { t } = useLanguage();
    const v = analysis.verdict;
    const days = Math.floor(analysis.days);
    let icon = <Hourglass className="h-6 w-6" aria-hidden="true" />;
    let title: string;
    let line: string;
    let tone: "wait" | "win" | "lead" = "wait";
    if (v.kind === "winner") {
        tone = "win";
        icon = <CircleCheck className="h-6 w-6" aria-hidden="true" />;
        const arm = analysis.arms.find((a) => a.id === v.armId);
        title = t("priceTest.v.winner", { price: formatIQD(priceOf(analysis, v.armId)) });
        line = t("priceTest.v.winnerLine", { pct: Math.round((arm?.chanceBest ?? 0) * 100) });
    } else if (v.kind === "no_winner_yet") {
        tone = "lead";
        icon = <TrendingUp className="h-6 w-6" aria-hidden="true" />;
        const arm = analysis.arms.find((a) => a.id === v.leaderId);
        title = t(running ? "priceTest.v.leading" : "priceTest.v.endedLeading", { price: formatIQD(priceOf(analysis, v.leaderId)) });
        line = t(running ? "priceTest.v.leadingLine" : "priceTest.v.endedLeadingLine", { pct: Math.round((arm?.chanceBest ?? 0) * 100) });
    } else if (v.kind === "about_the_same") {
        icon = <Scale className="h-6 w-6" aria-hidden="true" />;
        title = t("priceTest.v.same");
        line = t("priceTest.v.sameLine", { price: formatIQD(priceOf(analysis, v.leaderId)) });
    } else if (!running) {
        title = t("priceTest.v.endedEarly");
        line = t("priceTest.v.endedEarlyLine");
    } else {
        title = t("priceTest.v.early");
        line =
            v.daysLeft > 0 && v.ordersNeeded > 0
                ? t("priceTest.v.earlyBoth", { days: v.daysLeft, orders: v.ordersNeeded })
                : v.daysLeft > 0
                  ? t("priceTest.v.earlyDays", { days: v.daysLeft })
                  : t("priceTest.v.earlyOrders", { orders: v.ordersNeeded });
    }
    return (
        <section
            className={cn(
                CARD,
                "flex flex-wrap items-center gap-4 p-6",
                tone === "win" && "border-[#1F9D55] bg-[#1F9D55]/5",
                tone === "lead" && "border-[var(--ink)]",
            )}
            data-testid="price-test-verdict"
            data-verdict={v.kind}
        >
            <span
                className={cn(
                    "grid h-12 w-12 place-items-center rounded-2xl",
                    tone === "win" ? "bg-[#1F9D55] text-white" : "bg-[var(--card-border)]/60 text-foreground",
                )}
            >
                {icon}
            </span>
            <div className="min-w-0 flex-1">
                <h2 className="text-left text-xl font-bold text-foreground" dir="auto">
                    {title}
                </h2>
                <p className="text-left text-sm text-muted" dir="auto">
                    {line}
                </p>
            </div>
            <div className="text-left text-sm text-muted" dir="auto">
                {running ? t("priceTest.runningFor", { days }) : t("priceTest.ranFor", { days })}
            </div>
            {analysis.splitProblem && (
                <p className="flex w-full items-center gap-2 text-left text-sm text-[#E5243B] dark:text-red-400" dir="auto">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t("priceTest.splitProblem")}
                </p>
            )}
        </section>
    );
}

function ArmCard({ arm, analysis }: { arm: PriceTestArmResult; analysis: PriceTestAnalysis }) {
    const { t } = useLanguage();
    const v = analysis.verdict;
    const isWinner = v.kind === "winner" && v.armId === arm.id;
    const isLeader = (v.kind === "no_winner_yet" || v.kind === "about_the_same") && v.leaderId === arm.id;
    const pct = Math.round(arm.chanceBest * 100);
    const stats: Array<[string, string]> = [
        [t("priceTest.visitors"), formatCount(arm.visitors)],
        [t("priceTest.orders"), formatCount(arm.orders)],
        [t("priceTest.ordersPer100"), arm.ordersPer100.toFixed(1)],
        [t("priceTest.delivered"), formatCount(arm.delivered)],
        [t("priceTest.onTheWay"), formatCount(arm.onTheWay)],
        [t("priceTest.cancelled"), formatCount(arm.cancelled)],
        [t("priceTest.refused"), formatCount(arm.refused)],
    ];
    return (
        <section
            className={cn(CARD, "flex flex-col gap-5 p-6", isWinner && "border-[#1F9D55]")}
            data-testid={`price-test-arm-${arm.id}`}
        >
            <div className="flex items-center justify-between gap-3">
                <div className="text-3xl font-bold tabular-nums text-foreground">{formatIQD(arm.price)}</div>
                {isWinner && <Pill tone="ink">{t("priceTest.winnerPill")}</Pill>}
                {isLeader && <Pill>{t("priceTest.leaderPill")}</Pill>}
            </div>
            <div>
                <div className="text-left text-sm text-muted" dir="auto">
                    {t("priceTest.profitPer100")}
                </div>
                <div
                    className={cn("text-4xl font-bold tabular-nums", arm.profitPer100 < 0 ? "text-[#E5243B] dark:text-red-400" : "text-foreground")}
                    data-testid={`price-test-arm-${arm.id}-profit`}
                >
                    {formatIQD(arm.profitPer100)}
                </div>
                <div className="text-left text-xs text-muted" dir="auto">
                    {t("priceTest.range", { low: formatIQD(arm.low), high: formatIQD(arm.high) })}
                </div>
            </div>
            <div>
                <div className="mb-1.5 flex justify-between text-sm">
                    <span className="text-left text-muted" dir="auto">
                        {t("priceTest.chanceBest")}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">{pct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--card-border)]/60">
                    <div
                        className={cn("h-full rounded-full", isWinner ? "bg-[#1F9D55]" : "bg-[var(--ink)] dark:bg-[#EFFF00]")}
                        style={{ width: `${pct}%` }}
                    />
                </div>
            </div>
            <dl className="grid grid-cols-4 gap-x-4 gap-y-3 border-t border-[var(--card-border)] pt-4">
                {stats.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-left text-xs text-muted" dir="auto">
                            {label}
                        </dt>
                        <dd className="text-lg font-semibold tabular-nums text-foreground">{value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
