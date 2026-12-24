"use client";

import { QuietLink } from "@/components/layout/quiet-link";
import { Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/finances/summary/info-tip";
import { formatWhole, useMoneyText } from "@/components/finances/summary/money";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { OrderFunnel } from "@/lib/analytics/reports-calculations";

interface OrdersFunnelProps {
    funnel: OrderFunnel;
    /** Return orders of the period, and their value (null when money is hidden). */
    returns: { count: number; value: number | null };
    /** Opens Orders on one status for the report's days. */
    ordersHref: (status: string) => string;
    onOpenReturns: () => void;
}

type Tone = "loss" | "road" | "quiet";

interface Leak {
    key: string;
    count: number;
    label: string;
    tone: Tone;
    /** The Orders chip that lists exactly these orders; null when no chip does. */
    status: string | null;
}

interface Step {
    key: string;
    label: string;
    count: number;
    bar: string;
    leaks: Leak[];
}

const LEAK_TONE: Record<Tone, string> = {
    loss: "bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300",
    road: "bg-cyan-600/10 text-cyan-800 hover:bg-cyan-600/15 dark:text-cyan-300",
    quiet: "bg-stone-500/10 text-stone-600 hover:bg-stone-500/15 dark:text-stone-300",
};

/**
 * «وين راحت طلباتك»: the period's orders, step by step from arriving to
 * reaching the customer, with the orders that stopped at each step as chips
 * that open them on Orders. Replaces the eleven-row status list, which showed
 * every status but never where orders were lost.
 */
export function OrdersFunnel({ funnel, returns, ordersHref, onOpenReturns }: OrdersFunnelProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const money = useMoneyText();
    const leak = (key: string, count: number, tone: Tone, status: string | null): Leak[] =>
        count > 0 ? [{ key, count, tone, status, label: t(`reports.funnel.leak.${key}`, { n: formatWhole(count) }) }] : [];

    const steps: Step[] = [
        { key: "arrived", label: t("reports.funnel.arrived"), count: funnel.arrived, bar: "bg-stone-900 dark:bg-stone-200", leaks: [] },
        {
            key: "confirmed",
            label: t("reports.funnel.confirmed"),
            count: funnel.confirmed,
            bar: "bg-stone-500 dark:bg-stone-400",
            leaks: [
                ...leak("noResponse", funnel.noResponse, "loss", "no_response"),
                ...leak("cancelled", funnel.cancelled, "loss", "cancelled"),
                ...leak("suspended", funnel.suspended, "loss", "suspended"),
                ...leak("waiting", funnel.waiting, "quiet", null),
            ],
        },
        {
            key: "shipped",
            label: t("reports.funnel.shipped"),
            count: funnel.shipped,
            bar: "bg-[#0e9aa7]",
            leaks: leak("notShipped", funnel.confirmedNotShipped, "quiet", "confirmed"),
        },
        {
            key: "delivered",
            label: t("reports.funnel.delivered"),
            count: funnel.delivered,
            bar: "bg-[#13a06a]",
            leaks: [
                ...leak("inTransit", funnel.inTransit, "road", "in_transit"),
                ...leak("rejected", funnel.rejected, "loss", "rejected"),
                ...leak("returnedAfter", funnel.returnedAfterDelivery, "loss", null),
            ],
        },
    ];

    return (
        <section className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-5 max-md:px-4" data-testid="orders-funnel">
            <div className="flex items-center gap-2">
                <h2 className="text-[17px] font-semibold text-foreground">{t("reports.funnel.title")}</h2>
                <InfoTip text={t("reports.funnel.hint")} textDir={dir} />
            </div>
            <p className="mt-0.5 text-left text-[13px] text-muted" dir={dir}>
                {t("reports.funnel.subtitle", { n: formatWhole(funnel.arrived) })}
            </p>

            <ol className="mt-3">
                {steps.map((step) => {
                    const share = funnel.arrived > 0 ? (step.count / funnel.arrived) * 100 : 0;
                    return (
                        <li
                            key={step.key}
                            className="grid grid-cols-[112px_minmax(0,1fr)_96px_minmax(0,340px)] items-center gap-4 border-t border-[var(--card-border)] py-2.5 max-md:grid-cols-[84px_minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-2 first:border-t-0"
                            data-step={step.key}
                        >
                            <span className="text-left text-[14px] font-semibold text-foreground" dir={dir}>{step.label}</span>
                            <span className="relative h-6 overflow-hidden rounded-lg bg-stone-500/10" aria-hidden="true">
                                <span className={cn("absolute inset-y-0 start-0 rounded-lg", step.bar)} style={{ width: `${Math.max(share, step.count > 0 ? 1 : 0)}%` }} />
                            </span>
                            <span className="text-end text-[18px] font-semibold tabular-nums text-foreground">
                                {formatWhole(step.count)}
                                {step.key !== "arrived" && funnel.arrived > 0 && (
                                    <span className="ms-1.5 text-[12px] font-medium text-muted" data-share>{Math.round(share)}%</span>
                                )}
                            </span>
                            <span className="flex flex-wrap gap-1.5 max-md:col-span-3 max-md:empty:hidden">
                                {step.leaks.map((l) => {
                                    const chip = cn("whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium transition-colors", LEAK_TONE[l.tone]);
                                    return l.status === null ? (
                                        <span key={l.key} className={chip} dir={dir} data-leak={l.key}>{l.label}</span>
                                    ) : (
                                        <QuietLink key={l.key} href={ordersHref(l.status)} className={chip} dir={dir} data-leak={l.key}>{l.label}</QuietLink>
                                    );
                                })}
                            </span>
                        </li>
                    );
                })}
            </ol>

            {returns.count > 0 && (
                <button
                    type="button"
                    onClick={onOpenReturns}
                    className="mt-2 flex items-center gap-2 border-t border-[var(--card-border)] pt-3 text-[13px] text-muted transition-colors hover:text-foreground"
                    data-testid="funnel-returns"
                >
                    <Undo2 className="size-4 shrink-0" aria-hidden="true" />
                    <span dir={dir}>
                        {returns.value === null
                            ? t("reports.funnel.returns", { n: formatWhole(returns.count), count: returns.count })
                            : t("reports.funnel.returnsValue", { n: formatWhole(returns.count), count: returns.count, amount: money(returns.value) })}
                    </span>
                </button>
            )}
        </section>
    );
}
