"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Copy, Loader2, PackageCheck, ScanLine, Undo2 } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeQueues } from "@/hooks/use-prime-queues";
import { usePrimeOpenReturns } from "@/hooks/use-prime-open-returns";
import { toast } from "@/hooks/use-toast";
import type { PrimeProblem } from "@/lib/prime/problems";
import { primeHandedBack, primeReasonNote } from "@/lib/prime/track";
import { primeReasonText, primeWhen } from "@/lib/prime/when";
import { cn } from "@/lib/utils";

/**
 * The returns desk's «راجع من برايم» tab, the hybrid of Prime's own scan and
 * the desk's:
 *  - «استلمتها بتطبيق برايم»: parcels the store already collected in Prime's
 *    app. One button puts them all back on the shelf with Prime's reason;
 *    «افحص» opens one on the scanned list first.
 *  - «بالطريق إلك»: parcels Prime is still bringing back, oldest first.
 *    «وصل» puts one on the scanned list, to check and file as usual.
 *  - «رجّعتها هنا وبعدها مفتوحة ببرايم»: returns the desk took in that
 *    Prime still lists, so they get scanned in Prime's app too.
 */
export function PrimeExpectedReturnsPanel({
    prime, onArrived, onTakeAllIn, takingIn,
}: {
    prime: PrimeQueues;
    onArrived: (orderNumber: string) => void;
    onTakeAllIn: (orderIds: string[]) => void;
    takingIn: { done: number; total: number } | null;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [openListShown, setOpenListShown] = useState(false);
    const stillOpen = usePrimeOpenReturns(prime.connected).data ?? [];

    const back = [...(prime.queues?.back.problems ?? [])].sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
    const handedBack: PrimeProblem[] = [];
    const onTheWay: PrimeProblem[] = [];
    for (const problem of back) {
        const view = prime.data?.views.get(problem.orderId);
        if (!view || !prime.data?.orders.has(problem.orderId)) continue;
        (primeHandedBack(view) ? handedBack : onTheWay).push(problem);
    }

    if (handedBack.length === 0 && onTheWay.length === 0 && stillOpen.length === 0) {
        return <p className="py-12 text-center text-sm text-muted">{t("intake.primeBack.none")}</p>;
    }

    const parcelRow = (problem: PrimeProblem, action: ReactNode) => {
        const order = prime.data?.orders.get(problem.orderId);
        const view = prime.data?.views.get(problem.orderId);
        if (!order || !view) return null;
        const says = primeReasonText(primeReasonNote(view), t);
        return (
            <li key={problem.orderId} data-prime-back={order.order_id} className="flex items-center gap-3 px-3 py-2.5">
                <div dir={dir} className="min-w-0 flex-1 text-start">
                    <div className="flex min-w-0 items-center gap-2">
                        <b className="truncate text-sm text-foreground">{order.customer_name || order.order_id}</b>
                        <span className="shrink-0 text-xs text-muted">
                            #{order.order_id}
                            {order.city && <> · {order.city}</>}
                        </span>
                    </div>
                    <div className="truncate text-xs text-[#4A4A4A] dark:text-white/70">
                        {primeWhen(problem.since, t, language)}
                        {says && <span className="font-semibold text-[#8F1D13] dark:text-rose-300"> · {says}</span>}
                    </div>
                </div>
                {action}
            </li>
        );
    };

    const copyNumbers = () => {
        const numbers = stillOpen.map((r) => r.orderNumber);
        navigator.clipboard.writeText(numbers.join("\n")).then(
            () => toast.success(t("intake.primeBack.copied", { count: numbers.length })),
            () => toast.error(t("intake.primeBack.copyFailed")),
        );
    };

    return (
        <div className="flex flex-col gap-5">
            {handedBack.length > 0 && (
                <section data-prime-group="handed-back" className="flex flex-col gap-2">
                    <GroupHead icon={<PackageCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />} title={t("intake.primeBack.handedBack")} count={handedBack.length}>
                        <button
                            type="button"
                            onClick={() => onTakeAllIn(handedBack.map((p) => p.orderId))}
                            disabled={takingIn !== null}
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-[13px] font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                        >
                            {takingIn
                                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />{t("intake.primeBack.takingIn", { done: takingIn.done, total: takingIn.total })}</>
                                : <><Undo2 className="h-3.5 w-3.5" aria-hidden="true" />{t("intake.primeBack.takeAllIn")}</>}
                        </button>
                    </GroupHead>
                    <p dir={dir} className="text-start text-xs text-muted">{t("intake.primeBack.handedBackHint")}</p>
                    <ol className="flex flex-col divide-y divide-(--card-border) rounded-xl border border-emerald-200 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/5">
                        {handedBack.map((problem) => parcelRow(problem, (
                            <button
                                type="button"
                                onClick={() => {
                                    const number = prime.data?.orders.get(problem.orderId)?.order_id;
                                    if (number) onArrived(number);
                                }}
                                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-(--card-border) bg-white px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-black/5 dark:bg-white/5"
                            >
                                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("intake.primeBack.check")}
                            </button>
                        )))}
                    </ol>
                </section>
            )}

            {onTheWay.length > 0 && (
                <section data-prime-group="on-the-way" className="flex flex-col gap-2">
                    <GroupHead title={t("intake.primeBack.onTheWay")} count={onTheWay.length} />
                    <p dir={dir} className="text-start text-xs text-muted">{t("intake.primeBack.hint")}</p>
                    <ol className="flex flex-col divide-y divide-(--card-border) rounded-xl border border-(--card-border)">
                        {onTheWay.map((problem) => parcelRow(problem, (
                            <button
                                type="button"
                                onClick={() => {
                                    const number = prime.data?.orders.get(problem.orderId)?.order_id;
                                    if (number) onArrived(number);
                                }}
                                className={cn(
                                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-orange-500 px-3.5 text-[13px] font-bold text-white transition-colors hover:bg-orange-600",
                                    problem.handled && "opacity-90",
                                )}
                            >
                                <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("intake.primeBack.arrived")}
                            </button>
                        )))}
                    </ol>
                </section>
            )}

            {stillOpen.length > 0 && (
                <section data-prime-group="still-open" className="flex flex-col gap-2">
                    <GroupHead
                        title={t("intake.primeBack.stillOpen")}
                        count={stillOpen.length}
                        onToggle={() => setOpenListShown((s) => !s)}
                        open={openListShown}
                    >
                        <button
                            type="button"
                            onClick={copyNumbers}
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-(--card-border) px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-black/5"
                        >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("intake.primeBack.copyNumbers")}
                        </button>
                    </GroupHead>
                    <p dir={dir} className="text-start text-xs text-muted">{t("intake.primeBack.stillOpenHint")}</p>
                    {openListShown && (
                        <ol className="flex flex-col divide-y divide-(--card-border) rounded-xl border border-(--card-border)">
                            {stillOpen.map((row) => (
                                <li key={row.orderId} data-prime-open={row.orderNumber} className="flex items-center gap-3 px-3 py-2">
                                    <div dir={dir} className="min-w-0 flex-1 text-start">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <b className="truncate text-sm text-foreground">{row.customerName || row.orderNumber}</b>
                                            <span className="shrink-0 text-xs text-muted">#{row.orderNumber}</span>
                                        </div>
                                        <div className="truncate text-xs text-[#4A4A4A] dark:text-white/70">
                                            {[row.view.stepName, primeWhen(row.view.statusChangedAt ?? row.view.sentAt, t, language)].filter(Boolean).join(" · ")}
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>
            )}
        </div>
    );
}

function GroupHead({ icon, title, count, open, onToggle, children }: {
    icon?: ReactNode;
    title: string;
    count: number;
    open?: boolean;
    onToggle?: () => void;
    children?: ReactNode;
}) {
    const dir = useTextDir();
    const label = (
        <>
            {onToggle && (open ? <ChevronDown className="h-4 w-4 text-muted" aria-hidden="true" /> : <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />)}
            {icon}
            <span className="truncate">{title}</span>
            <span className="rounded-full bg-foreground/10 px-2 text-xs font-bold tabular-nums text-foreground">{count}</span>
        </>
    );
    return (
        <div className="flex items-center gap-3">
            {onToggle ? (
                <button type="button" dir={dir} onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 text-start text-sm font-bold text-foreground">
                    {label}
                </button>
            ) : (
                <h3 dir={dir} className="flex min-w-0 flex-1 items-center gap-2 text-start text-sm font-bold text-foreground">{label}</h3>
            )}
            {children}
        </div>
    );
}
