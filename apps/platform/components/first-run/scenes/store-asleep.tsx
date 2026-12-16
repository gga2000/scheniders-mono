"use client";

import { Moon, ShoppingBag } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { EXAMPLE_PRICES, PRODUCT_ICONS, TILES } from "./example-data";

const STARS = [
    [8, 14], [18, 40], [27, 10], [36, 62], [44, 22], [58, 12], [66, 48], [74, 18], [83, 34], [92, 9], [12, 72], [88, 70],
] as const;
const NIGHT = ["2:14", "3:40", "5:05"] as const;

/**
 * The shop's own store taking orders through the night: a phone with the
 * storefront, the moon, and new orders arriving one after another.
 * Pictures only.
 */
export function StoreAsleep() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="pointer-events-none relative h-[400px] select-none overflow-hidden rounded-3xl bg-[radial-gradient(90%_80%_at_20%_0%,#1d2440_0%,#0b0d16_60%)] text-white" aria-hidden="true" data-testid="store-asleep">
            {STARS.map(([x, y], i) => (
                <span key={i} className="fr-twinkle absolute h-1 w-1 rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%`, ["--fr-i" as string]: i }} />
            ))}
            <Moon className="absolute left-[9%] top-[12%] h-16 w-16 fill-[var(--nav-accent)] text-[var(--nav-accent)] drop-shadow-[0_0_30px_rgba(238,255,0,0.45)]" />

            <div className="absolute bottom-[-40px] left-1/2 h-[380px] w-[230px] -translate-x-1/2 rounded-[30px] border-[7px] border-neutral-800 bg-[var(--background)] p-3 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
                <span className="mx-auto mb-3 block h-1.5 w-14 rounded-full bg-neutral-300" />
                <div className="grid grid-cols-2 gap-2">
                    {[0, 2, 4, 3].map((tile, i) => (
                        <span key={i} className="grid gap-1.5 rounded-xl bg-white p-1.5">
                            <span className={cn("grid h-16 place-items-center rounded-lg", TILES[tile])}>
                                {(() => {
                                    const Icon = PRODUCT_ICONS[((i % 3) + 1) as 1 | 2 | 3];
                                    return <Icon className="h-8 w-8 text-white/90" strokeWidth={1.5} />;
                                })()}
                            </span>
                            <span className="h-1.5 w-3/4 rounded bg-neutral-200" />
                            <span className="h-5 rounded-md bg-neutral-900" />
                        </span>
                    ))}
                </div>
            </div>

            <div className="absolute right-[6%] top-[14%] grid w-[270px] gap-2.5">
                {NIGHT.map((time, i) => (
                    <span key={time} className="fr-toast flex items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5 text-black shadow-[0_16px_40px_-12px_rgba(238,255,0,0.45)]" style={{ ["--fr-i" as string]: i }}>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--nav-accent)]"><ShoppingBag className="h-4 w-4" /></span>
                        <span className="grid flex-1 justify-items-start">
                            <span dir={dir} className="text-sm font-extrabold">{t("ex.status.newOrder")}</span>
                            <span className="text-xs font-semibold tabular-nums text-neutral-500">{formatIQD(EXAMPLE_PRICES[(i + 1) as 1 | 2 | 3])}</span>
                        </span>
                        <span className="text-xs font-bold tabular-nums text-neutral-500">{time}</span>
                    </span>
                ))}
            </div>
        </div>
    );
}
