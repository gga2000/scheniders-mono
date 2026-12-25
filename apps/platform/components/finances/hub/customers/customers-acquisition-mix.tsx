"use client";

import { useMemo } from "react";
import { Users2 } from "lucide-react";
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { SectionCard } from "../primitives/section-card";
import { axisDate } from "../primitives/axis-date";
import { FinanceTooltip } from "../primitives/finance-tooltip";
import { FinanceValue } from "../primitives/finance-value";
import { PROFIT_COLOR } from "@/components/finances/summary/colors";
import type { AcquisitionMixPoint } from "@/hooks/use-finance-customers";
import { useLanguage } from "@/hooks/use-language";
import { formatIqdCompact } from "@scheniders/shared";

interface Props {
    data: AcquisitionMixPoint[];
}

/** One colour per group, the same in the key, the chart and its tooltip. */
const NEW_COLOR = PROFIT_COLOR;
const RETURNING_COLOR = "#a8a29e";

export function CustomersAcquisitionMix({ data }: Props) {
    const { t, language } = useLanguage();
    const series = useMemo(() => {
        const locale = language === "ar" ? "ar-IQ-u-nu-latn" : "en-US";
        return data.map((p) => ({
            label: prettyLabel(p.bucket, locale, (date) => t("finances.cust.mix.week", { date })),
            new_revenue: Math.round(p.new_revenue),
            returning_revenue: Math.round(p.returning_revenue),
            total: Math.round(p.new_revenue + p.returning_revenue),
        }));
    }, [data, language, t]);

    const totals = useMemo(() => {
        let n = 0, r = 0;
        for (const p of data) { n += p.new_revenue; r += p.returning_revenue; }
        return { n, r, total: n + r, share: n + r > 0 ? (r / (n + r)) * 100 : 0 };
    }, [data]);

    if (series.length === 0 || totals.total === 0) {
        return (
            <SectionCard
                title={t("finances.cust.mix.title")}
                subtitle={t("finances.cust.mix.emptySub")}
                icon={Users2}
            >
                <div className="py-10 text-center text-sm text-muted">
                    <bdi>{t("finances.cust.mix.empty")}</bdi>
                </div>
            </SectionCard>
        );
    }

    return (
        <SectionCard
            title={t("finances.cust.mix.title")}
            subtitle={t("finances.cust.mix.sub", { pct: totals.share.toFixed(0) })}
            icon={Users2}
        >
            <div className="flex flex-wrap gap-4 mb-4">
                <Stat
                    color={NEW_COLOR}
                    label={t("finances.cust.mix.new")}
                    value={totals.n}
                    share={totals.total > 0 ? (totals.n / totals.total) * 100 : 0}
                />
                <Stat
                    color={RETURNING_COLOR}
                    label={t("finances.cust.mix.returning")}
                    value={totals.r}
                    share={totals.total > 0 ? (totals.r / totals.total) * 100 : 0}
                />
            </div>
            <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                            <linearGradient id="newGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={NEW_COLOR} stopOpacity={0.55} />
                                <stop offset="95%" stopColor={NEW_COLOR} stopOpacity={0.05} />
                            </linearGradient>
                            <linearGradient id="returningGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={RETURNING_COLOR} stopOpacity={0.55} />
                                <stop offset="95%" stopColor={RETURNING_COLOR} stopOpacity={0.05} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" vertical={false} />
                        <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
                            axisLine={false}
                            tickLine={false}
                        />
                        <YAxis
                            tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => formatIqdCompact(v)}
                            width={48}
                        />
                        <Tooltip
                            content={(p) => (
                                <FinanceTooltip
                                    {...p}
                                    title={String(p.label ?? "")}
                                    rows={[
                                        { label: t("finances.cust.mix.tipNew"), value: Number(p.payload?.[0]?.payload?.new_revenue ?? 0), color: NEW_COLOR },
                                        { label: t("finances.cust.mix.tipReturning"), value: Number(p.payload?.[0]?.payload?.returning_revenue ?? 0), color: RETURNING_COLOR },
                                    ]}
                                />
                            )}
                        />
                        <Area
                            type="monotone"
                            dataKey="new_revenue"
                            stackId="1"
                            stroke={NEW_COLOR}
                            strokeWidth={2}
                            fill="url(#newGrad)"
                        />
                        <Area
                            type="monotone"
                            dataKey="returning_revenue"
                            stackId="1"
                            stroke={RETURNING_COLOR}
                            strokeWidth={2}
                            fill="url(#returningGrad)"
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </SectionCard>
    );
}

function Stat({ color, label, value, share }: { color: string; label: string; value: number; share: number }) {
    return (
        <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full" style={{ background: color }} aria-hidden="true" />
            <div>
                <div className="text-[10.5px] text-muted">{label}</div>
                <div className="flex items-baseline gap-1.5">
                    <FinanceValue value={value} className="text-sm font-semibold tabular-nums" />
                    <span className="text-[10.5px] text-muted tabular-nums">{share.toFixed(0)}%</span>
                </div>
            </div>
        </div>
    );
}

/** Bucket keys are Baghdad day keys; format them as UTC so the browser's zone never shifts the day. */
function prettyLabel(key: string, locale: string, week: (date: string) => string): string {
    const day = { month: "short", day: "numeric" } as const;
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
        return axisDate(new Date(`${key}T00:00:00Z`), locale, day);
    }
    if (key.startsWith("W-")) {
        return week(axisDate(new Date(`${key.slice(2)}T00:00:00Z`), locale, day));
    }
    if (/^\d{4}-\d{2}$/.test(key)) {
        return axisDate(new Date(`${key}-01T00:00:00Z`), locale, { month: "short", year: "2-digit" });
    }
    return key;
}

