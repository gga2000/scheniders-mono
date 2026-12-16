"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { useCountUp } from "../use-count-up";

/** A month that keeps climbing, as share of the chart's height (0..1). */
const MONTH = [0.18, 0.26, 0.22, 0.38, 0.33, 0.5, 0.44, 0.62, 0.58, 0.74, 0.7, 0.9];
const TILES = [
    { id: "profit", amount: 1_150_000, hero: true },
    { id: "sales", amount: 3_360_000, hero: false },
    { id: "courier", amount: 420_000, hero: false },
] as const;

/** A smooth line through the month on a 1000 x 200 box. */
function monthPath(): string {
    const pts = MONTH.map((v, i) => [(i / (MONTH.length - 1)) * 1000, 200 - v * 180] as const);
    return pts.reduce((d, [x, y], i) => {
        if (i === 0) return `M${x},${y}`;
        const [px, py] = pts[i - 1];
        const mx = (px + x) / 2;
        return `${d} C${mx},${py} ${mx},${y} ${x},${y}`;
    }, "");
}
const LINE = monthPath();

function Tile({ id, amount, hero }: { id: string; amount: number; hero: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    // Whole 250s, like real dinar amounts.
    const shown = Math.min(amount, Math.round(useCountUp(amount) / 250) * 250);
    return (
        <div
            className={cn(
                "relative grid justify-items-start gap-1.5 overflow-hidden rounded-3xl p-6",
                hero
                    ? "bg-[#0b0907] text-[#F4EFE9] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]"
                    : "bg-[var(--card-bg)] text-foreground shadow-[0_1px_0_rgba(0,0,0,0.04)]",
            )}
        >
            {hero && <span aria-hidden="true" className="absolute -right-10 -top-16 h-40 w-40 rounded-full bg-[#ffd29a]/25 blur-3xl" />}
            <span dir={dir} className={cn("relative text-[15px] font-bold", hero ? "text-[#F4EFE9]/60" : "text-muted-foreground")}>{t(`ex.money.${id}`)}</span>
            <span
                className={cn(
                    "relative text-[clamp(32px,3vw,44px)] font-extrabold tabular-nums leading-tight",
                    hero && "bg-gradient-to-b from-[#fff4e0] via-[#ffd29a] to-[#c9924f] bg-clip-text text-transparent",
                )}
            >
                {formatIQD(shown)}
            </span>
        </div>
    );
}

/** The Finances page when a shop is running: the three numbers count up and the month draws itself in gold. Pictures only. */
export function ExampleMoney() {
    const last = MONTH[MONTH.length - 1];
    return (
        <div className="pointer-events-none grid select-none gap-3" aria-hidden="true" data-testid="example-money">
            <div className="grid grid-cols-3 gap-3">
                {TILES.map((tile) => (
                    <Tile key={tile.id} {...tile} />
                ))}
            </div>
            <div className="relative h-56 overflow-hidden rounded-3xl bg-[#0b0907] px-6 pb-6 pt-8 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]">
                <div className="absolute inset-x-6 bottom-6 top-8 bg-[repeating-linear-gradient(180deg,rgba(244,239,233,0.07)_0_1px,transparent_1px_25%)]" />
                <div className="relative h-full">
                    <svg viewBox="0 0 1000 200" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
                        <defs>
                            <linearGradient id="fr-money-fill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#ffd29a" stopOpacity="0.45" />
                                <stop offset="100%" stopColor="#ffd29a" stopOpacity="0" />
                            </linearGradient>
                            <linearGradient id="fr-money-line" x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0%" stopColor="#c9924f" />
                                <stop offset="70%" stopColor="#ffd29a" />
                                <stop offset="100%" stopColor="#fff4e0" />
                            </linearGradient>
                        </defs>
                        <path className="fr-fade" d={`${LINE} L1000,200 L0,200 Z`} fill="url(#fr-money-fill)" />
                        <path
                            className="fr-draw"
                            d={LINE}
                            pathLength={1}
                            fill="none"
                            stroke="url(#fr-money-line)"
                            strokeWidth={4}
                            strokeLinecap="round"
                            style={{ filter: "drop-shadow(0 0 10px rgba(255,210,154,0.7))" }}
                        />
                    </svg>
                    <span
                        className="fr-fade absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fff4e0] shadow-[0_0_0_6px_rgba(255,210,154,0.25),0_0_30px_8px_rgba(255,210,154,0.7)]"
                        style={{ left: "100%", top: `${(1 - (last * 180) / 200) * 100}%` }}
                    />
                </div>
            </div>
        </div>
    );
}
