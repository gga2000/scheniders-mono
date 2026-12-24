"use client";

import { useLanguage } from "@/hooks/use-language";
import type { PrimeReturnsReason } from "@/lib/prime/returns";
import { cn, formatCount } from "@/lib/utils";

/** Why parcels came back: the reason and its count on a line, a thin bar under it. The longest bar is the most common reason. */
export function PrimeReasonBars({ reasons, limit }: { reasons: readonly PrimeReturnsReason[]; limit?: number }) {
    const { t } = useLanguage();
    const shown = limit === undefined ? reasons : reasons.slice(0, limit);
    const top = Math.max(1, ...shown.map((r) => r.parcels));
    return (
        <ul data-prime-reasons className="flex flex-col gap-3">
            {shown.map((r, i) => (
                <li key={r.reason ?? "none"} className="flex flex-col gap-1.5 text-[13px]">
                    <span className="flex items-baseline justify-between gap-3">
                        <span dir="auto" className={cn("min-w-0 truncate text-left", r.reason === null ? "text-muted" : "font-medium text-foreground")}>
                            {r.reason ?? t("prime.returns.noReason")}
                        </span>
                        <b className="tabular-nums text-foreground">{formatCount(r.parcels)}</b>
                    </span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-[#F1EFEA] dark:bg-white/10" aria-hidden="true">
                        <span
                            className={cn("block h-full rounded-full", r.reason === null ? "bg-[#C9C4BC] dark:bg-white/25" : i === 0 ? "bg-[#C9402F]" : "bg-[#E3A79E] dark:bg-rose-300/60")}
                            style={{ width: `${(r.parcels / top) * 100}%` }}
                        />
                    </span>
                </li>
            ))}
        </ul>
    );
}
