"use client";

import { useState } from "react";
import { Banknote, CheckCircle2, CreditCard, Landmark } from "lucide-react";
import { useMoneyWin } from "@/components/celebrations/money-win-store";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeStatementAction, usePrimeStatements, type PrimeStatementAction, type PrimeStatementEntryView } from "@/hooks/use-prime-statements";
import { toast } from "@/hooks/use-toast";
import { formatBaghdadShortDate } from "@/lib/customer-format";
import { paymentsHill } from "@/lib/goals/money-hill";
import { baghdadDayKey } from "@/lib/order-window";
import { PRIME_RECEIVED_METHODS, primeMoneyPlace, type PrimeReceivedMethod } from "@/lib/prime/money-state";
import { cn } from "@/lib/utils";
import { useActionProblem } from "./use-action-problem";

const ICON = { cash: Banknote, qi: CreditCard, transfer: Landmark } as const satisfies Record<PrimeReceivedMethod, typeof Banknote>;

/** A `YYYY-MM-DD` day as the page writes dates; noon in Baghdad, so it never slips to the day before. */
const dayInstant = (day: string) => `${day}T12:00:00+03:00`;

/**
 * «وصلتني الفلوس»: approving a statement says its numbers are right, this
 * says the money is in the store's hands. One tap on how it came ticks it for
 * the day shown (today unless changed); the tick can be taken back. When
 * Prime itself marks the payment as handed over, that is said and the tick
 * stays a choice.
 */
export function PrimeReceivedTick({ entry, parcels, className }: {
    entry: PrimeStatementEntryView;
    /** How many parcels it pays for. */
    parcels: number;
    className?: string;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const action = usePrimeStatementAction();
    const { data: list } = usePrimeStatements(true);
    const celebrate = useMoneyWin((s) => s.arrived);
    const problemOf = useActionProblem();
    const today = baghdadDayKey();
    const [day, setDay] = useState(today);
    const place = primeMoneyPlace(entry);

    const run = async (body: PrimeStatementAction) => {
        try {
            const problem = problemOf(await action.mutateAsync(body));
            if (problem) toast.error(problem);
            else if (body.action === "received" && entry.amount > 0) {
                celebrate({ amount: entry.amount, orders: parcels, hill: list?.connected ? paymentsHill(list.statements, entry.id) : null });
            }
        } catch {
            toast.error(t("prime.cash.error.failed"));
        }
    };

    if (entry.received) {
        const { on, method, by } = entry.received;
        const Icon = ICON[method];
        return (
            <div data-prime-received="ticked" className={cn("flex items-center gap-3 rounded-[14px] bg-[#F3F8F5] px-4 py-3 text-sm text-[#165C39] dark:bg-emerald-400/[0.08] dark:text-emerald-100", className)}>
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <p dir={dir} className="min-w-0 flex-1 text-left">
                    <b>{t("prime.received.done", { day: formatBaghdadShortDate(dayInstant(on), language), method: t(`prime.received.method.${method}`) })}</b>
                    {by && <span className="opacity-75"> · {t("prime.received.by", { name: by })}</span>}
                </p>
                <button type="button" disabled={action.isPending} onClick={() => run({ action: "not_received", id: entry.id })} className="shrink-0 text-[13px] font-semibold underline-offset-4 hover:underline disabled:opacity-60">
                    {t("prime.received.untick")}
                </button>
            </div>
        );
    }

    return (
        <div data-prime-received={place} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[14px] bg-[#FAF8F5] px-4 py-3 dark:bg-white/[0.04]", className)}>
            <p dir={dir} className="min-w-[180px] flex-1 text-left text-sm text-foreground">
                <b>{t("prime.received.ask")}</b>
                {place === "prime" && (
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {t("prime.received.primeSays")}
                    </span>
                )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
                <input
                    type="date"
                    value={day}
                    max={today}
                    onChange={(e) => setDay(e.target.value || today)}
                    aria-label={t("prime.received.day")}
                    className="h-9 rounded-full border border-[#E7E5E4] bg-white px-3 text-[13px] tabular-nums text-foreground outline-none focus:border-[#315EA8] dark:border-white/10 dark:bg-transparent"
                />
                {PRIME_RECEIVED_METHODS.map((method) => {
                    const Icon = ICON[method];
                    return (
                        <button
                            key={method}
                            type="button"
                            data-received-method={method}
                            disabled={action.isPending}
                            onClick={() => run({ action: "received", id: entry.id, on: day, method })}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E7E5E4] bg-white px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:border-[#1E1E1E] disabled:opacity-60 dark:border-white/10 dark:bg-transparent dark:hover:border-white/40"
                        >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {t(`prime.received.method.${method}`)}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
