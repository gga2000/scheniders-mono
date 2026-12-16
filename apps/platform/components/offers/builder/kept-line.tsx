"use client";

import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { KeptProduct } from "@/lib/offers/builder-model";
import { cn, formatIQD } from "@/lib/utils";
import { ProductThumb } from "../offers-ui";

/** Products listed under the worst one. */
const ROWS = 3;

interface Props {
    rows: readonly KeptProduct[];
    canSeeCost: boolean;
    /** The delivery the shop now pays per order, when the offer covers it. */
    deliveryGiven: number;
}

/**
 * What the merchant keeps per delivered one-piece order, the worst product
 * first, as a bar: the shopper's price split into cost, the rest of what
 * an order costs, and what is left. What each order costs the shop is one
 * number inside the bar, never named (Ali, 16 Dec).
 */
export function KeptLine({ rows, canSeeCost, deliveryGiven }: Props) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (!canSeeCost) {
        return (
            <p className="text-left text-sm text-muted" dir={dir} data-testid="ob-kept-hidden">
                {t("ob.kept.hidden")}
            </p>
        );
    }
    const counted = rows.filter((r) => r.kept !== null);
    const missing = rows.length - counted.length;
    const worst = counted[0];
    return (
        <div className="flex flex-col gap-3" data-testid="ob-kept">
            <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t("ob.kept.title")}</span>
                {worst && worst.kept !== null && (
                    <span
                        className={cn("text-2xl font-black tabular-nums", worst.kept < 0 ? "text-[#E5243B]" : "text-[#17803D] dark:text-[#5BD38A]")}
                        data-testid="ob-kept-worst"
                    >
                        {worst.kept < 0 ? t("ob.kept.loss", { v: formatIQD(-worst.kept) }) : t("ob.kept.value", { v: formatIQD(worst.kept) })}
                    </span>
                )}
            </div>
            {worst && worst.kept !== null && (
                <>
                    <div className="flex items-center gap-2">
                        {worst.kept < 0 ? (
                            <ShieldAlert className="h-4 w-4 shrink-0 text-[#E5243B]" aria-hidden="true" />
                        ) : (
                            <ShieldCheck className="h-4 w-4 shrink-0 text-[#17803D] dark:text-[#5BD38A]" aria-hidden="true" />
                        )}
                        <span className="text-left text-sm font-semibold" dir={dir}>
                            {t("ob.kept.worst", { name: worst.name })}
                        </span>
                    </div>
                    <Bar row={worst} />
                    <p className="text-left text-xs text-muted" dir={dir}>
                        {deliveryGiven > 0 ? t("ob.kept.afterDelivery", { fee: formatIQD(deliveryGiven) }) : t("ob.kept.after")}
                    </p>
                </>
            )}
            {counted.length > 1 && (
                <ul className="flex flex-col divide-y divide-[var(--card-border)] rounded-2xl border border-[var(--card-border)]">
                    {counted.slice(1, 1 + ROWS).map((r) => (
                        <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                            <ProductThumb src={r.image} size={28} />
                            <span className="min-w-0 flex-1 truncate" dir="auto">
                                {r.name}
                            </span>
                            <span className="text-xs text-muted tabular-nums">
                                {r.after < r.before && <s className="me-1.5">{formatIQD(r.before)}</s>}
                                {formatIQD(r.after)}
                            </span>
                            <span className={cn("w-28 text-right font-bold tabular-nums", (r.kept ?? 0) < 0 && "text-[#E5243B]")}>
                                {formatIQD(r.kept ?? 0)}
                            </span>
                        </li>
                    ))}
                    {counted.length > 1 + ROWS && (
                        <li className="px-3 py-2 text-left text-xs text-muted" dir={dir}>
                            {t("ob.kept.more", { n: counted.length - 1 - ROWS })}
                        </li>
                    )}
                </ul>
            )}
            {missing > 0 && (
                <p className="text-left text-xs text-muted" dir={dir} data-testid="ob-kept-missing">
                    {t("ob.kept.noCost", { n: missing })}
                </p>
            )}
        </div>
    );
}

/** The shopper's price as a bar: cost, the rest of the order's costs, what is left. */
function Bar({ row }: { row: KeptProduct }) {
    const kept = row.kept ?? 0;
    const price = Math.max(row.after, 1);
    const spent = row.after - kept;
    const keptPct = Math.max(0, Math.min(100, (kept / price) * 100));
    return (
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--card-border)]" aria-hidden="true">
            <i className="block h-full bg-[#121212]/70 dark:bg-white/50" style={{ width: `${Math.min(100, (spent / price) * 100)}%` }} />
            <i className="block h-full bg-[#17803D] transition-[width] duration-300" style={{ width: `${keptPct}%` }} />
        </div>
    );
}
