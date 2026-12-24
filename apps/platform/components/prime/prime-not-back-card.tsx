"use client";

import { Undo2 } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeNotBack } from "@/lib/prime/not-back";
import { formatCount } from "@/lib/utils";

/** «راجع وما وصلك»: returned parcels that never reached the shop, their goods' price and the longest wait (idea c2). */
export function PrimeNotBackCard({ parcels, goods, onOpen }: { parcels: readonly PrimeNotBack[]; goods: number; onOpen: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (parcels.length === 0) return null;
    return (
        <section data-prime-not-back={parcels.length} className="flex flex-col gap-3 rounded-[22px] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
            <div className="flex items-center justify-between gap-3">
                <h2 className="inline-flex items-center gap-2 font-bold text-foreground">
                    <Undo2 className="h-[18px] w-[18px] text-[#B42318] dark:text-rose-300" aria-hidden="true" />
                    {t("prime.notBack.title")}
                </h2>
                <span className="rounded-full bg-[#FBEAE8] px-2.5 py-1 text-xs font-bold text-[#8F1D13] dark:bg-rose-500/15 dark:text-rose-200">{t("prime.page.oldestAge", { count: parcels[0].days })}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
                <b className="text-[28px] font-bold leading-none tracking-tight tabular-nums text-foreground">{parcels.length}</b>
                <span dir={dir} className="text-[13px] text-muted">
                    {t("prime.notBack.goods", { amount: formatCount(Math.round(goods)) })}
                </span>
            </div>
            <button
                type="button"
                onClick={onOpen}
                className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--card-border)] px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-black/[0.04] dark:hover:bg-white/10"
            >
                {t("prime.notBack.open")}
            </button>
        </section>
    );
}
