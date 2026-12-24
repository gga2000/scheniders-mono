"use client";

import { motion } from "framer-motion";
import {
    TrendingUp, Wallet, Truck, HandCoins, PiggyBank, Landmark,
} from "lucide-react";
import { FinanceValue, formatFinance } from "../primitives/finance-value";
import { Delta } from "../primitives/delta";
import { Sparkline } from "../primitives/sparkline";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import type { FinanceOverviewResult } from "@/hooks/use-finance-overview";

interface HeroStripProps {
    data: FinanceOverviewResult;
    /** The cash still to collect on the shop's parcels on the road now (get_cash_on_the_road), as on the cash card and the Finances strip. */
    onTheRoad: number;
    onTileClick?: (tile: HeroTileId) => void;
    activeTile?: HeroTileId | null;
}

export type HeroTileId =
    | "gross_revenue"
    | "net_profit"
    | "cash_realized"
    | "cash_float"
    | "aov"
    | "delivery_rate";

type TileSpec = {
    id: HeroTileId;
    label: string;
    sublabel: string;
    /** null when there is nothing to measure yet: the tile shows a dash. */
    value: number | null;
    prevValue: number;
    series: number[];
    Icon: typeof TrendingUp;
    accent: string;
    currency?: "IQD" | "USD" | "none";
    decimals?: number;
    inverseDelta?: boolean;
    suffix?: string;
    /** How the number is worked out, shown on hover. */
    hint?: string;
};

export function HeroStrip({ data, onTheRoad, onTileClick, activeTile }: HeroStripProps) {
    const { t } = useLanguage();
    const revSeries = data.series.map((s) => s.revenue);
    const profitSeries = data.series.map((s) => s.profit);
    const ordersSeries = data.series.map((s) => s.orders);
    const deliveredSeries = data.series.map((s) => s.delivered_revenue);

    const tiles: TileSpec[] = [
        {
            id: "gross_revenue",
            label: t("finances.hero.gross"),
            sublabel: t("finances.hero.grossSub"),
            value: data.gross_revenue,
            prevValue: data.prev_gross_revenue,
            series: revSeries,
            Icon: TrendingUp,
            accent: "emerald",
        },
        {
            id: "net_profit",
            label: t("finances.hero.net"),
            sublabel: netSublabel(data, t),
            value: data.net_profit,
            prevValue: data.prev_net_profit,
            series: profitSeries,
            Icon: PiggyBank,
            accent: data.net_profit >= 0 ? "emerald" : "rose",
        },
        {
            id: "cash_realized",
            label: t("finances.hero.cashIn"),
            sublabel: t("finances.hero.cashInSub"),
            value: data.cash_realized,
            prevValue: data.prev_cash_realized,
            series: deliveredSeries,
            Icon: Landmark,
            accent: "cyan",
        },
        {
            id: "cash_float",
            label: t("finances.hero.float"),
            sublabel: t("finances.hero.floatSub"),
            value: onTheRoad,
            prevValue: 0,
            series: [],
            Icon: Truck,
            accent: "amber",
            inverseDelta: false,
        },
        {
            id: "aov",
            label: t("finances.hero.aov"),
            sublabel: t("finances.hero.orders", { count: data.orders_count }),
            value: data.aov,
            prevValue: data.prev_aov,
            series: ordersSeries,
            Icon: HandCoins,
            accent: "violet",
        },
        {
            id: "delivery_rate",
            label: t("finances.hero.rate"),
            sublabel: t("finances.hero.delivered", { count: data.delivered_count }),
            value: data.delivery_rate,
            prevValue: 0,
            series: [],
            Icon: Wallet,
            accent: "slate",
            currency: "none",
            decimals: 1,
            suffix: "%",
            hint: t("analytics.deliveryRate.def"),
        },
    ];

    const container = {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { staggerChildren: 0.04 } },
    };
    const item = { hidden: { y: 12, opacity: 0 }, show: { y: 0, opacity: 1 } };

    return (
        <motion.div data-guide="money-numbers"
            variants={container}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3"
        >
            {tiles.map((tile) => {
                const delta = tile.value !== null && tile.prevValue > 0 ? ((tile.value - tile.prevValue) / tile.prevValue) * 100 : null;
                const isActive = activeTile === tile.id;
                return (
                    <motion.button
                        key={tile.id}
                        variants={item}
                        onClick={() => onTileClick?.(tile.id)}
                        title={tile.hint}
                        className={cn(
                            "group relative flex flex-col items-stretch justify-start text-left rounded-2xl border p-4 transition-all overflow-hidden",
                            "bg-[var(--card-bg)] border-[var(--card-border)] hover:border-[var(--ink)]",
                            isActive && "ring-2 ring-[var(--ink)]"
                        )}
                    >
                        <div className="flex items-start justify-between mb-2 h-8">
                            <div className={cn(
                                "w-8 h-8 rounded-lg flex items-center justify-center",
                                accentToBg(tile.accent)
                            )}>
                                <tile.Icon className={cn("w-4 h-4", accentToText(tile.accent))} />
                            </div>
                            {delta !== null && (
                                <Delta value={delta} size="sm" inverse={tile.inverseDelta} />
                            )}
                        </div>
                        <div className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                            {tile.label}
                        </div>
                        <div className={cn("mt-1 flex items-baseline", tile.suffix === "%" ? "gap-0.5" : "gap-1")}>
                            {tile.value === null ? (
                                <span className="text-[22px] leading-none text-muted">—</span>
                            ) : (
                                <FinanceValue
                                    value={tile.value}
                                    currency={tile.currency ?? "IQD"}
                                    abbreviate
                                    decimals={tile.decimals}
                                    className="text-[22px] leading-none text-foreground"
                                />
                            )}
                            {tile.value !== null && tile.suffix && (
                                <span className="text-sm font-semibold text-muted tabular-nums">{tile.suffix}</span>
                            )}
                        </div>
                        <div className="text-[11px] text-muted mt-1 truncate"><bdi>{tile.sublabel}</bdi></div>
                        {tile.series.length > 0 && (
                            <div className={cn("mt-2 -mb-1", accentToText(tile.accent))}>
                                <Sparkline
                                    data={tile.series}
                                    width={180}
                                    height={22}
                                    stroke="currentColor"
                                    fill={accentToFill(tile.accent)}
                                    showDot
                                />
                            </div>
                        )}
                    </motion.button>
                );
            })}
        </motion.div>
    );
}

/** A loss while money is still on the way is mostly timing, so say how much is not counted yet instead of a scary margin. */
export function netSublabel(
    data: Pick<FinanceOverviewResult, "delivered_revenue" | "net_profit" | "cash_float" | "margin_pct">,
    t: (key: string, vars?: Record<string, string | number>) => string,
): string {
    if (data.delivered_revenue <= 0) return t("finances.hero.netNone");
    if (data.net_profit < 0 && data.cash_float > 0) {
        const { body } = formatFinance(data.cash_float, { abbreviate: true });
        return t("finances.hero.netPending", { amount: `${body} IQD` });
    }
    return t("finances.hero.netMargin", { pct: data.margin_pct.toFixed(1) });
}

function accentToBg(a: string): string {
    switch (a) {
        case "emerald": return "bg-emerald-500/10";
        case "rose": return "bg-rose-500/10";
        case "amber": return "bg-amber-500/10";
        case "violet": return "bg-violet-500/10";
        case "cyan": return "bg-cyan-500/10";
        default: return "bg-slate-500/10";
    }
}
function accentToText(a: string): string {
    switch (a) {
        case "emerald": return "text-emerald-600 dark:text-emerald-400";
        case "rose": return "text-rose-600 dark:text-rose-400";
        case "amber": return "text-amber-600 dark:text-amber-400";
        case "violet": return "text-violet-600 dark:text-violet-400";
        case "cyan": return "text-cyan-600 dark:text-cyan-400";
        default: return "text-slate-600 dark:text-slate-400";
    }
}
function accentToFill(a: string): string {
    switch (a) {
        case "emerald": return "rgba(16,185,129,0.14)";
        case "rose": return "rgba(244,63,94,0.14)";
        case "amber": return "rgba(245,158,11,0.14)";
        case "violet": return "rgba(139,92,246,0.14)";
        case "cyan": return "rgba(6,182,212,0.14)";
        default: return "rgba(100,116,139,0.12)";
    }
}
