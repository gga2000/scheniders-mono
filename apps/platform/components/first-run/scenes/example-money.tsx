"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { useCountUp } from "../use-count-up";

const BARS = [30, 42, 38, 55, 50, 68, 62, 80, 74, 96];
const TILES = [
    { id: "profit", amount: 1_150_000, hero: true },
    { id: "sales", amount: 3_360_000, hero: false },
    { id: "courier", amount: 420_000, hero: false },
] as const;

function Tile({ id, amount, hero }: { id: string; amount: number; hero: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    // Whole 250s, like real dinar amounts.
    const shown = Math.min(amount, Math.round(useCountUp(amount) / 250) * 250);
    return (
        <div className={cn("grid justify-items-start gap-1 rounded-2xl p-4", hero ? "bg-neutral-900 text-white" : "bg-[var(--card-bg)] text-foreground")}>
            <span dir={dir} className={cn("text-xs font-semibold", hero ? "text-neutral-300" : "text-muted-foreground")}>{t(`ex.money.${id}`)}</span>
            <span className={cn("text-2xl font-extrabold tabular-nums", hero && "text-[var(--nav-accent)]")}>{formatIQD(shown)}</span>
        </div>
    );
}

/** The Finances page when a shop is running: the three numbers count up and the month grows. Pictures only. */
export function ExampleMoney({ chartClass = "h-52" }: { chartClass?: string }) {
    return (
        <div className="pointer-events-none grid select-none gap-3" aria-hidden="true" data-testid="example-money">
            <div className="grid grid-cols-3 gap-3">
                {TILES.map((tile) => (
                    <Tile key={tile.id} {...tile} />
                ))}
            </div>
            <div className={cn("flex items-end gap-2.5 rounded-2xl bg-[var(--card-bg)] p-4", chartClass)}>
                {BARS.map((h, i) => (
                    <span
                        key={i}
                        className={cn("fr-grow flex-1 rounded-t-lg rounded-b-sm", i === BARS.length - 1 ? "bg-neutral-900" : "bg-[var(--card-border)]")}
                        style={{ height: `${h}%`, ["--fr-i" as string]: i }}
                    />
                ))}
            </div>
        </div>
    );
}
