"use client";

import Link from "next/link";
import { MessageSquareText, PackageCheck } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardData } from "@/hooks/use-prime-board";
import { primeAgeTone } from "@/lib/prime/board";
import type { PrimeNotBack } from "@/lib/prime/not-back";
import { primeNotBackDraft, primeTopicDraft, type PrimeTicketDraft } from "@/lib/prime/ticket-drafts";
import { cn, formatCount } from "@/lib/utils";
import { PrimeReasonTag } from "./prime-reason-tag";

const button =
    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E7E5E4] bg-white px-3.5 text-[13px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#F5F3EF] dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10";

const AGE_TONE = {
    ok: "text-muted",
    amber: "text-[#8A4B00] dark:text-amber-200",
    red: "text-[#8F1D13] dark:text-rose-200",
} as const;

/**
 * The returned parcels that never arrived, the longest wait first. Each one
 * either arrived after all («وصل، استلمه» opens the returns page on it) or
 * Prime is asked about it; one ready ticket asks about all of them.
 */
export function PrimeNotBackList({
    parcels,
    data,
    onBack,
    onAskPrime,
}: {
    parcels: readonly PrimeNotBack[];
    data: PrimeBoardData;
    onBack: () => void;
    onAskPrime: (orderId: string, draft: PrimeTicketDraft, label?: string) => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const facts = parcels.flatMap((p) => {
        const view = data.views.get(p.orderId);
        const order = data.orders.get(p.orderId);
        return view && order ? [{ ...p, view, order, parcel: { orderNumber: order.order_id, caseId: view.caseId, days: p.days } }] : [];
    });

    return (
        <section data-prime-not-back-list className="flex min-w-0 flex-col gap-3 rounded-[22px] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[17px] font-bold text-foreground">
                    {t("prime.notBack.title")} <span className="tabular-nums text-muted">· {facts.length}</span>
                </h2>
                <div className="flex items-center gap-3">
                    <button type="button" onClick={onBack} className="text-xs font-semibold text-[#315EA8] hover:underline dark:text-sky-300">
                        {t("prime.page.backToNeeds")}
                    </button>
                    {facts.length > 1 && (
                        <button
                            type="button"
                            data-prime-not-back-all
                            onClick={() => onAskPrime(facts[0].orderId, primeNotBackDraft(facts.map((f) => f.parcel), t))}
                            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#315EA8] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1F3F75]"
                        >
                            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                            {t("prime.notBack.askAll")}
                        </button>
                    )}
                </div>
            </div>
            {facts.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">{t("prime.page.emptyList")}</p>
            ) : (
                <ol className="flex flex-col">
                    {facts.map(({ orderId, days, primeSaysBack, view, order, parcel }) => (
                        <li key={orderId} data-prime-parcel={orderId} className="grid min-h-[68px] grid-cols-[minmax(0,1fr)_120px_auto] items-center gap-4 border-t border-[#F0EDE7] py-2.5 first:border-t-0 dark:border-white/10">
                            <div className="flex min-w-0 flex-col items-start gap-1">
                                <span dir={dir} className="max-w-full truncate text-left text-sm">
                                    <b className="text-foreground">{order.customer_name || order.order_id}</b>
                                    <span className="text-xs text-muted">
                                        {" · "}
                                        {order.order_id}
                                        {order.city && ` · ${order.city}`}
                                    </span>
                                </span>
                                <span className="flex max-w-full items-center gap-1.5">
                                    <PrimeReasonTag view={view} />
                                    <span dir={dir} className="truncate text-xs text-muted">
                                        {primeSaysBack ? t("prime.notBack.primeSaysBack") : view.stepName}
                                    </span>
                                </span>
                            </div>
                            <div className="flex flex-col items-end gap-0.5 text-right">
                                <span className={cn("text-[13px] font-bold", AGE_TONE[primeAgeTone(days)])}>{t("prime.row.age", { count: days })}</span>
                                <span className="text-xs tabular-nums text-muted">
                                    {formatCount(Math.round(order.price))} {t("common.iqd")}
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button type="button" onClick={() => onAskPrime(orderId, primeTopicDraft("notBack", parcel, t))} className={button}>
                                    <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.page.askPrime")}
                                </button>
                                <Link href={`/returns?order=${encodeURIComponent(order.order_id)}`} className={cn(button, "border-[#CFE6D8] text-[#165C39] dark:border-emerald-400/30 dark:text-emerald-300")}>
                                    <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.notBack.arrived")}
                                </Link>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}
