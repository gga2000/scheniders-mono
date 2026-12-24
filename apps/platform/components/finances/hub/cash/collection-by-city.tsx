"use client";

import { motion } from "framer-motion";
import { MapPin } from "lucide-react";
import { SectionCard } from "../primitives/section-card";
import { FinanceValue } from "../primitives/finance-value";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { governorateLabel } from "@scheniders/shared";
import type { GovernorateCollection } from "@/hooks/use-cash-position";

interface Props {
    rows: GovernorateCollection[];
}

export function CollectionByCity({ rows }: Props) {
    const { t, language } = useLanguage();
    // Starts with an amount like 81K, so the direction cannot be read off the first letter.
    const textDir = useTextDir();
    const top = rows.slice(0, 10);
    const hasAtRisk = rows.some((r) => r.at_risk_value > 0);

    if (rows.length === 0) {
        return (
            <SectionCard
                title={t("finances.cash.cityTitle")}
                subtitle={t("finances.cash.cityNone")}
                icon={MapPin}
                accent="violet"
            >
                <div className="py-8 text-center text-sm text-muted">
                    <bdi>{t("finances.cash.cityEmpty")}</bdi>
                </div>
            </SectionCard>
        );
    }

    return (
        <SectionCard
            title={t("finances.cash.cityTitle")}
            subtitle={t("finances.cash.citySub", { count: rows.length })}
            icon={MapPin}
            accent="violet"
        >
            <div className="space-y-2">
                {top.map((r, i) => {
                    const rateTone =
                        r.rate >= 85 ? "text-emerald-600 dark:text-emerald-400" :
                            r.rate >= 70 ? "text-amber-600 dark:text-amber-400" :
                                "text-rose-600 dark:text-rose-400";
                    const barTone =
                        r.rate >= 85 ? "bg-emerald-500/60" :
                            r.rate >= 70 ? "bg-amber-500/60" :
                                "bg-rose-500/60";
                    return (
                        <motion.div
                            key={r.code}
                            initial={{ opacity: 0, x: -4 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.03 }}
                            className="group"
                        >
                            <div className="flex items-center justify-between gap-3 mb-1">
                                <span className="text-[13px] font-medium text-foreground truncate" title={r.code}>
                                    {governorateLabel(r.code, language)}
                                </span>
                                <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                    <span className={cn("text-[12px] font-semibold", rateTone)}>
                                        {r.rate.toFixed(0)}%
                                    </span>
                                    <FinanceValue
                                        value={r.delivered_value}
                                        currency="IQD"
                                        abbreviate
                                        className="text-[12px] text-muted"
                                    />
                                </div>
                            </div>
                            <div className="relative h-1.5 rounded-full bg-[var(--background)] overflow-hidden">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${Math.min(100, r.rate)}%` }}
                                    transition={{ duration: 0.5, delay: i * 0.03 + 0.1, ease: "easeOut" }}
                                    className={cn("absolute inset-y-0 left-0 rounded-full", barTone)}
                                />
                            </div>
                            <div className="mt-0.5 flex items-center gap-3 text-[10px] text-muted">
                                <span><bdi>{t("finances.cash.cityDelivered", { delivered: r.delivered, attempted: r.attempted })}</bdi></span>
                                {r.at_risk_value > 0 && (
                                    <span className="text-rose-500">
                                        · <bdi dir={textDir}>{t("finances.cash.cityRisk", { value: formatAbbrev(r.at_risk_value) })}</bdi>
                                    </span>
                                )}
                            </div>
                        </motion.div>
                    );
                })}
            </div>
            {hasAtRisk && (
                <div className="mt-4 pt-3 border-t border-[var(--card-border)] text-[11px] text-muted">
                    <bdi>{t("finances.cash.cityNote")}</bdi>
                </div>
            )}
        </SectionCard>
    );
}

function formatAbbrev(n: number): string {
    const abs = Math.abs(n);
    if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
    return `${n}`;
}
