"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { productSoldBy } from "@scheniders/shared";
import { ArrowLeft, ChartNoAxesColumn, PenLine } from "lucide-react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { CARD, ProductThumb, QUIET_BTN } from "@/components/offers/offers-ui";
import { useLanguage } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import { usePermission } from "@/hooks/use-permission";
import { useCostRises } from "@/hooks/use-cost-rises";
import { useProductReport } from "@/hooks/use-product-report";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { PERMISSIONS } from "@/lib/permissions";
import { REPORT_PERIODS, orderCount, reportByUnit, type ReportPeriod } from "@/lib/products/product-report";
import { cn } from "@/lib/utils";
import { ReportCosts } from "./report-costs";
import { ReportHill } from "./report-hill";
import { ReportKept } from "./report-kept";
import { ReportOutcomes } from "./report-outcomes";
import { ReportRefusals } from "./report-refusals";

/**
 * One product's own report: its orders over time with what was changed on it,
 * how the orders ended, how many came back beside the other products, what
 * stays from each, and what it cost over time.
 */
export function ProductReportPage({ productId }: { productId: string }) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const [period, setPeriod] = useState<ReportPeriod>(90);
    const report = useProductReport(productId, period);
    const { products } = useProductsCrud();
    const product = products.find((p) => p.id === productId);
    const rise = useCostRises(products).find((r) => r.id === productId);
    const canEdit = usePermission().can(PERMISSIONS.EDIT_PRODUCTS);
    const by = useMemo(() => productSoldBy(product), [product]);
    const data = useMemo(() => report.data && reportByUnit(report.data, by), [report.data, by]);
    const costs = data?.costs;

    return (
        <div className={cn(balooArabic.variable, balooDigits.variable, "bidi-text min-h-screen w-full px-6 pb-10 pt-4")} data-testid="product-report-page">
            <div className="flex w-full flex-col gap-6">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-4">
                        <ProductThumb src={product?.image_url} size={64} className="rounded-2xl" />
                        <div className="flex min-w-0 flex-col gap-1">
                            <h1 className="max-w-[640px] truncate pb-1 text-left text-[28px] font-black leading-snug tracking-[-0.02em] text-foreground" dir="auto">
                                {product?.name ?? t("productReport.title")}
                            </h1>
                            <p className="flex items-center gap-2 text-sm font-semibold text-muted">
                                {t("productReport.title")}
                                {product && <span className="tabular-nums">· {amount.productPrice(product)}</span>}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="inline-flex h-12 items-center gap-1 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1" role="group" aria-label={t("productReport.period")}>
                            {REPORT_PERIODS.map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    aria-pressed={period === p}
                                    onClick={() => setPeriod(p)}
                                    className={cn("h-full rounded-xl px-4 text-sm font-bold", period === p ? "bg-[var(--ink)] text-white dark:bg-primary dark:text-primary-foreground" : "text-muted hover:text-foreground")}
                                    data-testid={`product-report-days-${p}`}
                                >
                                    <span dir="auto">{t(`productReport.days.${p}`)}</span>
                                </button>
                            ))}
                        </div>
                        {canEdit && (
                            <Link href={`/products/${productId}/edit`} className={cn(QUIET_BTN, "bg-[var(--card-bg)]")}>
                                <PenLine className="h-4 w-4" aria-hidden="true" />
                                {t("productReport.edit")}
                            </Link>
                        )}
                        <Link href="/products" className={cn(QUIET_BTN, "bg-[var(--card-bg)]")}>
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            {t("productReport.back")}
                        </Link>
                    </div>
                </header>

                {report.isError ? (
                    <div className={cn(CARD, "flex items-center justify-between gap-4 p-6")} role="alert">
                        <p className="text-left text-sm font-semibold text-foreground" dir="auto">
                            {t("productReport.loadFailed")}
                        </p>
                        <button type="button" className={QUIET_BTN} onClick={() => void report.refetch()}>
                            {t("productReport.retry")}
                        </button>
                    </div>
                ) : !data ? (
                    <div className="flex flex-col gap-6" aria-busy="true">
                        <div className={cn(CARD, "h-[480px] animate-pulse")} />
                        <div className={cn(CARD, "h-[220px] animate-pulse")} />
                    </div>
                ) : (
                    <div className={cn("flex flex-col gap-6 transition-opacity", report.isPlaceholderData && "opacity-50")} aria-busy={report.isPlaceholderData}>
                        {orderCount(data.outcomes) === 0 ? (
                            <div className={cn(CARD, "flex flex-col items-center gap-4 px-6 py-16 text-center")} data-testid="product-report-empty">
                                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-[#EFFF00] text-[#121212]" aria-hidden="true">
                                    <ChartNoAxesColumn className="h-7 w-7" />
                                </span>
                                <h2 className="text-xl font-black text-foreground" dir="auto">
                                    {t(`productReport.empty.${period}`)}
                                </h2>
                                <p className="text-sm text-muted" dir="auto">
                                    {t("productReport.emptyHint")}
                                </p>
                            </div>
                        ) : (
                            <>
                                <ReportHill key={period} report={data} period={period} />
                                <ReportOutcomes outcomes={data.outcomes} />
                                <div className={cn("grid gap-6", data.kept && "lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.55fr)]")}>
                                    <ReportRefusals name={product?.name ?? ""} report={data} />
                                    {data.kept && <ReportKept kept={data.kept} />}
                                </div>
                            </>
                        )}
                        {costs && <ReportCosts productId={productId} report={{ ...data, costs }} by={by} rise={rise} />}
                    </div>
                )}
            </div>
        </div>
    );
}
