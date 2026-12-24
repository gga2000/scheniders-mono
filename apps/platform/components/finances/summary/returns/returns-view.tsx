"use client";

import { useMemo } from "react";
import { PackageCheck } from "lucide-react";
import type { Order } from "@/lib/supabase";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useRefundAnalytics } from "@/hooks/use-refund-analytics";
import { RefundOrdersTable, RefundsTimeline } from "@/components/finances/hub/refunds/refunds-tab";
import { returnReasons } from "@/lib/finance/return-reasons";
import { changePct } from "@/lib/finance/summary";
import { NumberTicker } from "@/components/ui/number-ticker";
import { ChangeChip, isShownChange, formatChange } from "../change-chip";
import { LOSS_COLOR } from "../colors";
import { BarList, type BarRow } from "../bar-list";
import { Money, formatWhole } from "../money";
import { StripCell } from "../strip-cell";
import { StripMoney, TabStrip } from "../tab-strip";
import { SummaryCard } from "../summary-card";
import { MissingReasons } from "./missing-reasons";

interface ReturnsViewProps {
    orders: Order[];
    period: { start: Date; end: Date };
    compareRange: { start: Date; end: Date } | null;
}

const ROWS_SHOWN = 6;

/**
 * The Returns tab of the Finances page: how many came back, what they cost
 * and why. A box with nothing to show is left out. The table is the one of the
 * Advanced page (hub/refunds), as it is.
 */
export function ReturnsView({ orders, period, compareRange }: ReturnsViewProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const data = useRefundAnalytics(orders, period, compareRange);
    const { reasons, missing } = useMemo(() => returnReasons(data.orders), [data.orders]);

    const total = data.orders.length;
    if (total === 0) {
        return (
            <SummaryCard title={t("fin.tab.returns")} textDir={dir} testId="returns-none">
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                    <PackageCheck className="size-9 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <p className="text-[14px] text-muted" dir={dir}>{t("finances.refundsTab.ordersEmpty")}</p>
                </div>
            </SummaryCard>
        );
    }

    const change = changePct(data.totalValue, data.valuePrev);
    const boxes = [
        { id: "reasons", title: t("fin.ret.reasons"), rows: reasons.map((r) => ({ ...r, key: r.reason, label: r.reason })) },
        { id: "products", title: t("finances.refundsTab.products"), rows: data.products.map((p) => ({ key: p.name, label: p.name, count: p.orders, value: p.value })) },
        { id: "cities", title: t("fin.ret.cities"), rows: data.byCity.map((c) => ({ key: c.city, label: c.city, count: c.count, value: c.value })) },
    ].filter((box) => box.rows.length > 0);
    const toBar = (row: { key: string; label: string; count: number; value: number }): BarRow => ({
        key: row.key,
        label: row.label,
        amount: row.count,
        color: LOSS_COLOR,
        value: formatWhole(row.count),
        aside: <Money value={row.value} />,
    });

    return (
        <div className="space-y-5" data-testid="returns-view">
            <TabStrip
                name={t("fin.tab.returns")}
                testId="returns-strip"
                cells={4}
                label={t("fin.ret.count")}
                hint={t("fin.ret.count.hint")}
                figure={<NumberTicker value={total} format={{ maximumFractionDigits: 0 }} />}
                note={<bdi>{t("fin.ret.count.note", { paid: formatWhole(data.totalCount), count: data.totalCount })}</bdi>}
            >
                <StripCell
                    order={1}
                    testId="paid_back"
                    label={t("fin.ret.paid")}
                    hint={t("fin.ret.paid.hint")}
                    value={<StripMoney value={data.totalValue} />}
                    note={isShownChange(change) ? <ChangeChip value={change} lowerIsBetter /> : null}
                />
                <StripCell
                    order={2}
                    testId="rate"
                    label={t("fin.ret.rate")}
                    hint={t("fin.ret.rate.hint")}
                    value={<bdi dir="ltr">{data.refundRate === 0 ? "0%" : formatChange(data.refundRate)}</bdi>}
                    note={data.refundRatePrev > 0 ? <bdi>{t("fin.ret.rate.before", { pct: formatChange(data.refundRatePrev) })}</bdi> : null}
                />
                <StripCell
                    order={3}
                    testId="waiting"
                    label={t("fin.ret.waiting")}
                    hint={t("fin.ret.waiting.hint")}
                    value={formatWhole(data.pendingReturns)}
                    note={data.pendingReturns > 0 ? <Money value={data.pendingReturnsValue} /> : null}
                />
                <StripCell
                    order={4}
                    testId="first_reason"
                    label={t("fin.ret.first")}
                    hint={t("fin.ret.first.hint")}
                    value={<bdi className="block truncate" title={reasons[0]?.reason}>{reasons[0]?.reason ?? "—"}</bdi>}
                    note={reasons[0]
                        ? <bdi>{t("fin.ret.times", { n: formatWhole(reasons[0].count), count: reasons[0].count })}</bdi>
                        : t("fin.ret.first.none")}
                />
            </TabStrip>

            {missing.length > 0 && <MissingReasons rows={missing} />}

            {boxes.length > 0 && (
                <div className="grid grid-cols-1 gap-5 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
                    {boxes.map((box) => (
                        <SummaryCard key={box.id} title={box.title} textDir={dir} testId={`returns-${box.id}`} className="h-full">
                            <BarList rows={box.rows.slice(0, ROWS_SHOWN).map(toBar)} />
                        </SummaryCard>
                    ))}
                </div>
            )}

            {data.totalCount > 1 && <RefundsTimeline data={data} />}
            <RefundOrdersTable orders={data.orders} />
        </div>
    );
}
