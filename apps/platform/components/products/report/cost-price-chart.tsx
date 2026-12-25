"use client";

import { useState, type PointerEvent } from "react";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { useLanguage } from "@/hooks/use-language";
import { reportDate, type Step } from "@/lib/products/product-report";
import { formatCount } from "@/lib/utils";

const TOP = 26;
const BOTTOM = 28;
/** Room on the right for the two names and their numbers. */
const NAMES = 132;

interface CostPriceChartProps {
    price: readonly Step[];
    cost: readonly Step[];
    from: number;
    to: number;
}

const valueAt = (line: readonly Step[], at: number): number | null => {
    let held: number | null = null;
    for (const s of line) if (s.at <= at) held = s.value;
    return held;
};

/** Price and cost as two stepped lines on one scale; the green between them is what a piece leaves. */
export function CostPriceChart({ price, cost, from, to }: CostPriceChartProps) {
    const { t } = useLanguage();
    const [ref, { width, height }] = useElementSize<HTMLDivElement>();
    const [at, setAt] = useState<number | null>(null);
    const plot = Math.max(1, width - NAMES);
    const max = Math.max(1, ...price.map((s) => s.value), ...cost.map((s) => s.value));
    const x = (ms: number) => (to > from ? ((ms - from) / (to - from)) * plot : 0);
    const y = (v: number) => TOP + (1 - v / max) * (height - TOP - BOTTOM);
    const path = (line: readonly Step[]) =>
        line.map((s, i) => `${i === 0 ? `M${x(s.at)},` : `H${x(s.at)}V`}${y(s.value)}`).join("") + (line.length > 0 ? `H${plot}` : "");

    // The green band, one box for each stretch where both are known and hold.
    const turns = [...new Set([...price, ...cost].map((s) => s.at))].sort((a, b) => a - b);
    const bands = turns.flatMap((start, i) => {
        const p = valueAt(price, start);
        const c = valueAt(cost, start);
        const end = turns[i + 1] ?? to;
        return p !== null && c !== null && p > c ? [{ start, end, p, c }] : [];
    });

    const last = { price: price[price.length - 1]?.value ?? null, cost: cost[cost.length - 1]?.value ?? null };
    // The names keep 34 px between them when the two lines end close together.
    const priceY = last.price === null ? 0 : y(last.price);
    const costY = last.cost === null ? 0 : last.price === null ? y(last.cost) : Math.max(y(last.cost), priceY + 34);

    const move = (e: PointerEvent<HTMLDivElement>) => {
        const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
        setAt(px <= plot ? from + (Math.max(0, px) / plot) * (to - from) : null);
    };
    const hover = at === null ? null : { price: valueAt(price, at), cost: valueAt(cost, at) };

    return (
        <div ref={ref} dir="ltr" className="relative h-[230px]" onPointerMove={move} onPointerLeave={() => setAt(null)}>
            {width > 0 && (
                <svg width={width} height={height} className="absolute inset-0 block" role="img" aria-label={t("productReport.costs")}>
                    <line x1={0} x2={plot} y1={height - BOTTOM} y2={height - BOTTOM} stroke="var(--card-border)" />
                    {bands.map((b) => (
                        <rect key={b.start} x={x(b.start)} y={y(b.p)} width={x(b.end) - x(b.start)} height={y(b.c) - y(b.p)} className="fill-[#0E9F6E]/12 dark:fill-[#34D399]/15" />
                    ))}
                    <path d={path(cost)} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-[#E5243B]" />
                    <path d={path(price)} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-[var(--foreground)]" />
                    {cost.slice(1).map((s) => (
                        <circle key={s.at} cx={x(s.at)} cy={y(s.value)} r={5} className="fill-[#E5243B] stroke-[var(--card-bg)]" strokeWidth={2} />
                    ))}
                    {at !== null && <line x1={x(at)} x2={x(at)} y1={TOP - 10} y2={height - BOTTOM} stroke="var(--foreground-muted)" strokeDasharray="3 3" />}
                    <text x={0} y={height - 8} fontSize={12} className="fill-[var(--foreground-muted)]">{reportDate(from, to)}</text>
                    <text x={plot} y={height - 8} fontSize={12} textAnchor="end" className="fill-[var(--foreground-muted)]">{reportDate(to, to)}</text>
                </svg>
            )}
            {width > 0 && last.price !== null && <Name top={priceY} left={plot} dot="bg-[var(--foreground)]" label={t("productReport.price")} value={last.price} />}
            {width > 0 && last.cost !== null && <Name top={costY} left={plot} dot="bg-[#E5243B]" label={t("productReport.cost")} value={last.cost} />}
            {at !== null && hover && (
                <div
                    className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-xl bg-[var(--ink)] px-3 py-2 text-xs font-semibold text-white dark:bg-white dark:text-[#121212]"
                    style={{ left: x(at), transform: x(at) > plot / 2 ? "translateX(calc(-100% - 10px))" : "translateX(10px)" }}
                >
                    <p className="tabular-nums opacity-70">{reportDate(at, to)}</p>
                    {hover.price !== null && <p dir="auto">{t("productReport.price")} <bdi className="tabular-nums">{formatCount(hover.price)}</bdi></p>}
                    {hover.cost !== null && <p dir="auto">{t("productReport.cost")} <bdi className="tabular-nums">{formatCount(hover.cost)}</bdi></p>}
                    {hover.price !== null && hover.cost !== null && <p dir="auto">{t("productReport.left")} <bdi className="tabular-nums">{formatCount(hover.price - hover.cost)}</bdi></p>}
                </div>
            )}
        </div>
    );
}

function Name({ top, left, dot, label, value }: { top: number; left: number; dot: string; label: string; value: number }) {
    return (
        <span className="absolute flex -translate-y-1/2 flex-col pl-3 leading-tight" style={{ top, left }}>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
                {label}
            </span>
            <span className="text-left text-[15px] font-bold tabular-nums text-foreground">{formatCount(value)}</span>
        </span>
    );
}
