"use client";

import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeStatements } from "@/hooks/use-prime-statements";
import { cn, formatCount } from "@/lib/utils";

/** An amount with a small «د.ع» after it; a dash, never a 0 that reads as "nothing", when Prime could not be read. */
function Money({ value, unread = false, className }: { value: number | null; unread?: boolean; className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (unread) return <b className={cn("tabular-nums text-muted", className)}>—</b>;
    return (
        <b dir={dir} className={cn("whitespace-nowrap tabular-nums", className)}>
            {value === null ? "…" : formatCount(Math.round(value))}
            {value !== null && <span className="ms-1 text-[0.6em] font-semibold text-muted">{t("common.iqd")}</span>}
        </b>
    );
}

/** One line of the parts list: a colour square, what it is, the amount. */
function Part({ id, swatch, label, children, className }: { id: string; swatch?: string; label: ReactNode; children: ReactNode; className?: string }) {
    const dir = useTextDir();
    return (
        <div data-prime-money={id} className={cn("flex items-center justify-between gap-4 py-1.5 text-[13px]", className)}>
            <span dir={dir} className="flex min-w-0 items-center gap-2 text-left">
                {swatch && <i aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-[3px]", swatch)} />}
                <span className="min-w-0 truncate">{label}</span>
            </span>
            {children}
        </div>
    );
}

/**
 * One money bar instead of three boxes (round 1, idea v2): the total Prime
 * holds or carries for the store, its parts listed like a bank line (paid
 * and waiting for approval, still on the road), the button to review the
 * waiting statements, and the newest statement's difference as a red line
 * only when there is one. Statements are the administrators' money: a member
 * sees only the cash on the road.
 */
export function PrimeMoneyStrip({ onRoad, admin, onReview }: { onRoad: number; admin: boolean; onReview?: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const statements = usePrimeStatements(admin);
    const answer = statements.data?.connected ? statements.data : null;
    const waiting = answer ? answer.statements.filter((s) => s.approval === null) : [];
    const waitingTotal = waiting.reduce((sum, s) => sum + s.amount, 0);
    // The difference belongs to the newest payment and counts only until it is approved.
    const latest = answer?.latest ?? null;
    const diff = latest && waiting.some((s) => s.id === latest.id) ? Math.abs(latest.summary.diff) : 0;
    // Prime's payments could not be read (and none were read before): the two amounts are unknown.
    const unread = statements.isError && statements.data === undefined;

    if (!admin) {
        return (
            <section aria-label={t("prime.page.moneyStrip")} className="flex items-center justify-between gap-4 rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-4">
                <Part id="on_road" label={<span className="text-muted">{t("prime.page.moneyOnRoad")}</span>} className="w-full py-0">
                    <Money value={onRoad} className="text-2xl text-foreground" />
                </Part>
            </section>
        );
    }

    const total = unread || statements.isPending ? null : waitingTotal + onRoad;
    const share = (part: number) => (total && total > 0 ? `${Math.max(part > 0 ? 1 : 0, (part / total) * 100)}%` : "0%");

    return (
        <section aria-label={t("prime.page.moneyStrip")} data-prime-money-bar className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-center gap-8 rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-5 max-lg:grid-cols-1 max-lg:gap-4">
            <div className="flex min-w-0 flex-col gap-2">
                <span dir={dir} className="text-left text-[13px] text-muted">
                    {t("prime.money.total")}
                </span>
                <Money value={total} unread={unread} className="text-[32px] leading-none text-foreground" />
                <div aria-hidden="true" className="flex h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
                    <i data-bar="waiting" className="block h-full bg-[var(--ink)] dark:bg-white" style={{ width: share(waitingTotal) }} />
                    <i data-bar="on_road" className="block h-full bg-[#B8B3AA]" style={{ width: share(onRoad) }} />
                </div>
                {waiting.length > 0 && onReview && (
                    <button
                        type="button"
                        data-prime-review
                        onClick={onReview}
                        className="mt-1 inline-flex h-10 w-fit items-center rounded-full bg-[var(--ink)] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-[var(--ink)]"
                    >
                        {t("prime.money.review", { count: waiting.length })}
                    </button>
                )}
            </div>
            <div className="flex min-w-0 flex-col divide-y divide-[var(--card-border)]">
                <Part
                    id="waiting"
                    swatch="bg-[var(--ink)] dark:bg-white"
                    label={
                        <>
                            {t("prime.money.waiting")}
                            {unread ? <span className="text-muted"> · {t("prime.page.moneyUnread")}</span> : waiting.length > 0 && <span className="text-muted"> · <bdi>{t("prime.page.moneyWaitingCount", { count: waiting.length })}</bdi></span>}
                        </>
                    }
                >
                    <Money value={statements.isPending ? null : waitingTotal} unread={unread} className="text-[15px] text-foreground" />
                </Part>
                <Part id="on_road" swatch="bg-[#B8B3AA]" label={t("prime.money.onRoad")}>
                    <Money value={onRoad} className="text-[15px] text-foreground" />
                </Part>
                {diff > 0 && (
                    <Part
                        id="diff"
                        label={
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                                <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                {t("prime.money.diff")}
                            </span>
                        }
                        className="text-[#B42318] dark:text-rose-300"
                    >
                        <Money value={diff} className="text-[15px]" />
                    </Part>
                )}
            </div>
        </section>
    );
}
