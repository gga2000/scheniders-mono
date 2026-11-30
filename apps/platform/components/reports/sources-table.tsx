"use client";

import { cn } from "@/lib/utils";
import { AdChannelBadge } from "@/components/orders/ad-channel-badge";
import { InfoTip } from "@/components/finances/summary/info-tip";
import { Money, formatWhole } from "@/components/finances/summary/money";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { resolveChannel } from "@/lib/ad-attribution";
import type { OrderSourceRow, OrderSources } from "@/lib/analytics/order-sources";

interface SourcesTableProps {
    data: OrderSources;
}

/**
 * «منين تجي الطلبات»: one list for the period's orders, by the ad network the
 * customer clicked, or by the system that entered the order when there was no
 * ad. Every order sits in one row, so the rows add up to the orders on the
 * Summary tab. Ranked by the money that landed.
 */
export function SourcesTable({ data }: SourcesTableProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (data.rows.length === 0) return null;

    const showMoney = data.totalRevenue !== null;
    const grid = showMoney
        ? "grid-cols-[minmax(0,190px)_minmax(0,1fr)_104px_80px_150px_130px]"
        : "grid-cols-[minmax(0,190px)_minmax(0,1fr)_104px_80px]";
    // The widest bar is the leader, so small rows stay visible. Without money access the bar measures orders.
    const weight = (row: OrderSourceRow) => (showMoney ? row.revenue ?? 0 : row.orders);
    const maxWeight = Math.max(...data.rows.map(weight), 1);
    const head = "text-[12px] font-medium text-muted";

    return (
        <section className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6" data-testid="sources-table">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="flex items-center gap-1.5">
                        <h2 className="text-[17px] font-semibold text-foreground">{t("reports.tab.sources")}</h2>
                        <InfoTip text={t("reports.sources.hint")} textDir={dir} />
                    </div>
                    <p className="mt-0.5 text-left text-[13px] text-muted" dir={dir}>
                        {t(showMoney ? "reports.sources.subtitle" : "reports.sources.subtitleNoMoney")}
                    </p>
                </div>
                <p className="text-left text-[13px] text-muted" dir={dir} data-testid="sources-ad-share">
                    {t("reports.sources.adShare", { pct: Math.round(data.adShare) })}
                </p>
            </div>

            <div className={cn("mt-4 grid items-center gap-4 border-b border-[var(--card-border)] pb-2", grid)}>
                <span className={head}>{t("reports.sources.col.source")}</span>
                <span aria-hidden="true" />
                <span className={cn(head, "text-end")}>{t("reports.sources.col.orders")}</span>
                <span className={cn(head, "text-end")} title={t("reports.sources.deliveryHint")}>{t("reports.sources.col.delivery")}</span>
                {showMoney && <span className={cn(head, "text-end")}>{t("reports.sources.col.money")}</span>}
                {showMoney && <span className={cn(head, "text-end")}>{t("reports.sources.col.perOrder")}</span>}
            </div>

            <ol>
                {data.rows.map((row) => (
                    <li
                        key={`${row.kind}:${row.key}`}
                        className={cn("grid items-center gap-4 border-b border-[var(--card-border)] py-2.5 last:border-b-0", grid)}
                        data-source-row={row.key}
                        data-kind={row.kind}
                    >
                        <span className="min-w-0 text-left" dir={dir}>
                            {row.kind === "channel" ? (
                                <AdChannelBadge
                                    attribution={{
                                        channel: resolveChannel(row.key),
                                        // An unrecognised network keeps its raw name; the generic bucket gets a word.
                                        source: row.key === "other" ? t("reports.sources.other") : row.key,
                                    }}
                                    compact
                                />
                            ) : (
                                <span className="text-[14px] font-medium text-foreground">{t(`reports.source.name.${row.key}`, row.key)}</span>
                            )}
                        </span>
                        <span className="relative h-2 overflow-hidden rounded-full bg-stone-500/10" aria-hidden="true">
                            <span
                                className="absolute inset-y-0 start-0 rounded-full bg-[#4f63d8]"
                                style={{ width: `${Math.max((weight(row) / maxWeight) * 100, row.orders > 0 ? 2 : 0)}%` }}
                            />
                        </span>
                        <span className="text-end text-[15px] font-semibold tabular-nums text-foreground">
                            {formatWhole(row.orders)}
                            <span className="ms-1.5 text-[12px] font-medium text-muted">{Math.round(row.share)}%</span>
                        </span>
                        <span className="text-end text-[14px] tabular-nums text-foreground">
                            {row.deliveryRate === null ? "—" : `${Math.round(row.deliveryRate)}%`}
                        </span>
                        {showMoney && (
                            <span className="text-end text-[14px] font-semibold text-foreground">
                                <Money value={row.revenue ?? 0} />
                            </span>
                        )}
                        {showMoney && (
                            <span className="text-end text-[14px] text-muted">
                                <Money value={row.perOrder ?? 0} />
                            </span>
                        )}
                    </li>
                ))}
            </ol>
        </section>
    );
}
