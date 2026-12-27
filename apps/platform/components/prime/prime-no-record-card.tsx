"use client";

import Link from "next/link";
import { ChevronRight, SearchX } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeNoRecord } from "@/hooks/use-prime-no-record";

/** «بالطريق وما إلها رقم ببرايم»: orders in transit with no Prime parcel, which no status read will ever close. Hidden when there are none. */
export function PrimeNoRecordCard() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { data } = usePrimeNoRecord();
    if (!data || data.count === 0) return null;
    const more = data.count - data.orders.length;
    return (
        <section data-prime-no-record={data.count} className="flex flex-col gap-3 rounded-[22px] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
            <div className="flex items-center justify-between gap-3">
                <h2 className="inline-flex items-center gap-2 font-bold text-foreground">
                    <SearchX className="h-[18px] w-[18px] text-[#8A4B00] dark:text-amber-300" aria-hidden="true" />
                    {t("prime.noRecord.title")}
                </h2>
                <b className="text-[22px] font-bold leading-none tabular-nums text-foreground">{data.count}</b>
            </div>
            <p dir={dir} className="text-[13px] leading-relaxed text-muted">
                {t("prime.noRecord.body")}
            </p>
            <ul className="flex flex-col">
                {data.orders.map((order) => (
                    <li key={order.id}>
                        <Link
                            href={`/orders?order=${encodeURIComponent(order.id)}`}
                            className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-[13px] text-foreground transition-colors hover:bg-black/[0.04] dark:hover:bg-white/10"
                        >
                            <b className="shrink-0 font-semibold tabular-nums">{order.order_id}</b>
                            <span className="min-w-0 flex-1 truncate text-muted">{[order.customer_name, order.city].filter(Boolean).join(" · ")}</span>
                            <ChevronRight className="rtl:-scale-x-100 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                        </Link>
                    </li>
                ))}
            </ul>
            {more > 0 && <span className="px-2 text-xs font-semibold text-muted">{t("prime.noRecord.more", { count: more })}</span>}
        </section>
    );
}
