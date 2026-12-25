"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle, X } from "lucide-react";
import { Dialog, DialogClose, DialogDescription, DialogTitle } from "@scheniders/ui";
import { DialogWindowContent } from "@scheniders/ui/dialog";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardData } from "@/hooks/use-prime-board";
import { usePrimeProblemMark } from "@/hooks/use-prime-shipments";
import { toast } from "@/hooks/use-toast";
import { fillName, savedName } from "@/lib/greeting-name";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import type { PrimeCall } from "@/lib/prime/calls";
import { cn, formatCount } from "@/lib/utils";
import { PRIME_CALL_RESULTS } from "./prime-problem-actions";

/**
 * «اتصالات اليوم»: everyone who needs a phone call about a parcel, on one
 * page: the ones whose delivery day has come first. The number is big enough
 * to dial from the desk phone, and one tap records what the customer said, so
 * nobody calls twice.
 */
export function PrimeCallList({ calls, data, onClose }: { calls: readonly PrimeCall[]; data: PrimeBoardData; onClose: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const mark = usePrimeProblemMark();
    // The list as it was when it opened: a call that is done stays, ticked, instead of jumping away.
    const [queue] = useState(() => [...calls]);
    const [done, setDone] = useState<ReadonlyMap<string, string>>(new Map());
    const [busy, setBusy] = useState<string | null>(null);

    const save = async (orderId: string, result: string) => {
        setBusy(orderId);
        try {
            if (!(await mark({ action: "handled", orderId, note: result }))) throw new Error("not saved");
            setDone((now) => new Map(now).set(orderId, result));
        } catch {
            toast.error(t("prime.problems.saveFailed"));
        } finally {
            setBusy(null);
        }
    };

    const copyAll = async () => {
        const lines = queue.flatMap(({ orderId, why }) => {
            const order = data.orders.get(orderId);
            return order && !done.has(orderId) ? [`${order.customer_name} · ${order.phone} · ${order.order_id} · ${t(`prime.next.${why}`)}`] : [];
        });
        try {
            await navigator.clipboard.writeText(lines.join("\n"));
            toast.success(t("prime.calls.copied"));
        } catch {
            toast.error(t("prime.calls.copyFailed"));
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogWindowContent data-prime-call-list className="left-1/2 top-1/2 flex max-h-[min(760px,92vh)] w-[min(820px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-[26px] shadow-2xl">
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--card-border)] px-6 py-4">
                    <div className="min-w-0">
                        <DialogTitle className="text-[17px] font-bold text-foreground">{t("prime.calls.title")}</DialogTitle>
                        <DialogDescription dir={dir} className="text-left text-[13px] text-muted">
                            {t("prime.calls.progress", { done: done.size, total: queue.length })}
                        </DialogDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void copyAll()}
                            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#E7E5E4] px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-[#F5F3EF] dark:border-white/10 dark:hover:bg-white/10"
                        >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("prime.calls.copy")}
                        </button>
                        <DialogClose aria-label={t("common.close")} className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/10">
                            <X className="h-[18px] w-[18px]" aria-hidden="true" />
                        </DialogClose>
                    </div>
                </header>
                <ol className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-2">
                    {queue.map(({ orderId, why }) => {
                        const order = data.orders.get(orderId);
                        if (!order) return null;
                        const result = done.get(orderId);
                        const cash = data.cash.get(orderId);
                        return (
                            <li
                                key={orderId}
                                data-prime-call={orderId}
                                className={cn(
                                    "grid grid-cols-[minmax(0,1fr)_140px_270px] items-center gap-4 border-t border-[var(--card-border)] py-3.5 transition-opacity first:border-t-0",
                                    result && "opacity-55",
                                )}
                            >
                                <div dir={dir} className="min-w-0 text-left">
                                    <b className="block truncate text-[15px] text-foreground">{order.customer_name || order.order_id}</b>
                                    <span className="block truncate text-xs text-muted">
                                        {[order.order_id, order.city, cash ? `${formatCount(Math.round(cash))} ${t("common.iqd")}` : null].filter(Boolean).join(" · ")}
                                    </span>
                                    <span className="mt-0.5 block truncate text-xs font-semibold text-foreground">{t(`prime.next.${why}`)}</span>
                                </div>
                                <a href={`tel:${order.phone}`} className="font-mono text-[17px] font-bold tabular-nums tracking-tight text-foreground hover:underline">
                                    {order.phone}
                                </a>
                                {result ? (
                                    <span className="inline-flex items-center justify-end gap-1.5 text-[13px] font-semibold text-[#165C39] dark:text-emerald-300">
                                        <Check className="h-4 w-4" aria-hidden="true" />
                                        {result}
                                    </span>
                                ) : (
                                    <div className="flex items-center justify-end gap-1.5">
                                        {PRIME_CALL_RESULTS.map((key) => (
                                            <button
                                                key={key}
                                                type="button"
                                                data-call-result={key}
                                                disabled={busy !== null}
                                                onClick={() => void save(orderId, t(`prime.problems.result.${key}`))}
                                                className="inline-flex h-9 items-center whitespace-nowrap rounded-full border border-[#E7E5E4] px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-[#F5F3EF] disabled:opacity-60 dark:border-white/10 dark:hover:bg-white/10"
                                            >
                                                {t(`prime.problems.result.${key}`)}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            aria-label={t("prime.problems.whatsapp")}
                                            title={t("prime.problems.whatsapp")}
                                            onClick={() => openWhatsAppChat(order.phone, fillName(t("prime.problems.wa.failed", { order: order.order_id }), savedName(order.customer_name)), t)}
                                            className="flex h-9 w-9 items-center justify-center rounded-full text-[#165C39] transition-colors hover:bg-[#E3F2E9] dark:text-emerald-300 dark:hover:bg-emerald-400/10"
                                        >
                                            <MessageCircle className="h-[18px] w-[18px]" aria-hidden="true" />
                                        </button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ol>
            </DialogWindowContent>
        </Dialog>
    );
}
