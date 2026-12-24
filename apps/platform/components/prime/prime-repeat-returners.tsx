"use client";

import Link from "next/link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeRepeatReturners } from "@/hooks/use-prime-repeat-returners";

/** Customers whose Prime parcels keep coming back, each linked to their page with Shield; nothing when there are none. */
export function PrimeRepeatReturners() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const repeat = usePrimeRepeatReturners(true);
    if (repeat.returners.length === 0) return null;
    return (
        <section data-prime-repeat className="flex min-w-0 flex-col gap-4 rounded-[22px] bg-[var(--card-bg)] p-[22px] shadow-[var(--card-shadow)]" aria-labelledby="prime-returns-repeat">
            <h2 id="prime-returns-repeat" dir={dir} className="text-left text-lg font-bold text-foreground">
                {t("prime.returns.repeat")}
            </h2>
            <ul className="flex flex-col">
                {repeat.returners.map((r) => (
                    <li key={r.phone} className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-t border-[#EFECE6] text-sm first:border-t-0 dark:border-white/10">
                        <span dir="auto" className="truncate text-left text-foreground">
                            <b className="font-semibold">{r.name ?? r.phone}</b>
                            {r.name && <span className="text-muted"> · {r.phone}</span>}
                        </span>
                        <span className="tabular-nums text-[#8F1D13] dark:text-rose-300">{t("prime.returns.repeatCount", { count: r.returned })}</span>
                        <Link href={`/customers/${encodeURIComponent(r.phone)}`} className="inline-flex h-8 items-center rounded-full border border-[var(--card-border)] px-3 text-xs font-semibold text-foreground hover:bg-black/[0.04] dark:hover:bg-white/10">
                            {t("prime.returns.repeatShield")}
                        </Link>
                    </li>
                ))}
            </ul>
            <p dir={dir} className="text-left text-xs leading-relaxed text-muted">
                {t("prime.returns.repeatNote")}
            </p>
        </section>
    );
}
