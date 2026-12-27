"use client";

import type { ReactNode } from "react";
import { ChevronRight, FileCheck2, TriangleAlert } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeHome } from "@/hooks/use-prime-home";
import { usePrimeStatements } from "@/hooks/use-prime-statements";
import { primeMoneyPlace, primePaymentSums } from "@/lib/prime/money-state";
import { cn, formatCount } from "@/lib/utils";

/** An amount with a small «د.ع» after it; a dash, never a 0 that reads as "nothing", when Prime could not be read. */
function Money({ value, unread = false, rolls = false, className }: { value: number | null; unread?: boolean; rolls?: boolean; className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (unread) return <b className={cn("tabular-nums opacity-60", className)}>—</b>;
    return (
        <b dir={dir} className={cn("whitespace-nowrap tabular-nums", className)}>
            {value === null ? "…" : rolls ? <RollingNumber from={0} value={value} format={formatCount} /> : formatCount(Math.round(value))}
            {value !== null && <span data-unit className="ms-1 text-[max(0.45em,11px)] font-semibold">{t("common.iqd")}</span>}
        </b>
    );
}

/** One line of the parts list: a colour square, what it is, the amount. With `onOpen` the whole line opens what it counts. */
function Part({ id, swatch, label, children, className, onOpen }: { id: string; swatch?: string; label: ReactNode; children: ReactNode; className?: string; onOpen?: () => void }) {
    const dir = useTextDir();
    const line = (
        <>
            <span dir={dir} className="flex min-w-0 items-center gap-2 text-left">
                {swatch && <i aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-full", swatch)} />}
                <span className="min-w-0 truncate">{label}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
                {children}
                {onOpen && <ChevronRight aria-hidden="true" className="rtl:-scale-x-100 h-4 w-4 text-white/40 transition-transform group-hover:translate-x-0.5" />}
            </span>
        </>
    );
    const look = cn("flex w-full items-center justify-between gap-4 py-2.5 text-[13px] text-white/80", className);
    return onOpen ? (
        <button type="button" data-prime-money={id} onClick={onOpen} className={cn(look, "group transition-colors hover:text-white")}>
            {line}
        </button>
    ) : (
        <div data-prime-money={id} className={look}>
            {line}
        </div>
    );
}

/**
 * One money bar instead of three boxes (round 1, idea v2), drawn as the dark
 * money card the home page uses: the total that has not reached the store,
 * its parts listed like a bank line with one colour each (paid by Prime but
 * not in hand, delivered and not paid yet, still on the road), and the newest
 * statement's difference only when there is one. Statements nobody checked
 * are their own line with the button to review them, outside the total: most
 * of them are money long in the store's hands. Statements are the
 * administrators' money: a member sees the parcels' cash only.
 */
export function PrimeMoneyStrip({
    onRoad,
    admin,
    onReview,
    onOpenStatement,
}: {
    onRoad: number;
    admin: boolean;
    /** Starts the one-by-one review of the statements nobody approved. */
    onReview?: () => void;
    /** Opens one statement, to tick that its money arrived. */
    onOpenStatement?: (id: number) => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const statements = usePrimeStatements(admin);
    // Delivered parcels Prime has not paid for yet (last 60 days), the home page's «لدى برايم لك».
    const home = usePrimeHome(true);
    const owed = home.summary?.owed.cash ?? null;
    const answer = statements.data?.connected ? statements.data : null;
    const payments = answer?.statements ?? [];
    const { out, toApprove } = primePaymentSums(payments);
    const firstOut = payments.find((s) => primeMoneyPlace(s) === "out");
    // The difference belongs to the newest payment and counts only until it is approved.
    const latest = answer?.latest ?? null;
    const diff = latest && payments.some((s) => s.id === latest.id && s.approval === null) ? Math.abs(latest.summary.diff) : 0;
    // Prime's payments could not be read (and none were read before): the two amounts are unknown.
    const unread = admin && statements.isError && statements.data === undefined;
    const outKnown = admin ? (unread || statements.isPending ? null : out.amount) : 0;

    const total = outKnown === null || owed === null ? null : outKnown + owed + onRoad;
    const share = (part: number) => (total && total > 0 ? `${Math.max(part > 0 ? 1 : 0, (part / total) * 100)}%` : "0%");

    return (
        <section aria-label={t("prime.page.moneyStrip")} data-prime-money-bar className="relative grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-10 overflow-hidden rounded-[22px] bg-[var(--ink)] px-7 py-6 text-white shadow-[var(--card-shadow)] max-lg:grid-cols-1 max-lg:gap-5 dark:bg-[#181818] dark:ring-1 dark:ring-white/10">
            {/* A soft light in the corner, so the card reads as the page's one dark, important thing. */}
            <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-[#EFFF00]/10 max-md:bg-[#ffd29a]/10 blur-3xl" />
            <div className="relative flex min-w-0 flex-col gap-3">
                <span className="flex items-center justify-between gap-3">
                    <span dir={dir} className="text-left text-[13px] text-white/60">
                        {t(admin ? "prime.money.total" : "prime.money.totalMember")}
                    </span>
                    <span aria-hidden="true" className="inline-flex h-6 items-center rounded-full bg-[#315EA8] px-2.5">
                        <span className="h-2 w-[26px] bg-white [mask:url(/assets/prime-mark.svg)_center/contain_no-repeat]" />
                    </span>
                </span>
                <Money rolls value={total} unread={unread} className="text-[40px] font-bold leading-none tracking-tight text-white [&>[data-unit]]:text-white/50" />
                <div aria-hidden="true" className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-white/10">
                    {admin && <i data-bar="out" className="block h-full rounded-full bg-[#EFFF00] max-md:bg-white" style={{ width: share(out.amount) }} />}
                    <i data-bar="owed" className="block h-full rounded-full bg-[#7FA3E0]" style={{ width: share(owed ?? 0) }} />
                    <i data-bar="on_road" className="block h-full rounded-full bg-[#F2B48A]" style={{ width: share(onRoad) }} />
                </div>
                {admin && toApprove.count > 0 && onReview && (
                    <div className="mt-1 flex items-center gap-3.5">
                        <button
                            type="button"
                            data-prime-review
                            onClick={onReview}
                            className="inline-flex h-10 w-fit shrink-0 items-center gap-2 rounded-full bg-[#EFFF00] max-md:bg-[#ffd29a] px-5 text-[13px] font-bold text-[#1E1E1E] transition-transform hover:scale-[1.02] active:scale-[0.98]"
                        >
                            <FileCheck2 aria-hidden="true" className="h-4 w-4" />
                            {t("prime.money.review", { count: toApprove.count })}
                        </button>
                        <span dir={dir} data-prime-to-approve className="min-w-0 text-left text-xs leading-relaxed text-white/60">
                            {t("prime.money.toApprove", { amount: formatCount(toApprove.amount) })}
                        </span>
                    </div>
                )}
            </div>
            <div className="relative flex min-w-0 flex-col divide-y divide-white/10">
                {admin && (
                    <Part
                        id="out"
                        swatch="bg-[#EFFF00] max-md:bg-white"
                        onOpen={firstOut && onOpenStatement ? () => onOpenStatement(firstOut.id) : undefined}
                        label={
                            <>
                                {t("prime.money.out")}
                                {unread ? <span className="text-white/50"> · {t("prime.page.moneyUnread")}</span> : out.count > 0 && <span className="text-white/50"> · <bdi>{t("prime.page.moneyWaitingCount", { count: out.count })}</bdi></span>}
                            </>
                        }
                    >
                        <Money value={statements.isPending ? null : out.amount} unread={unread} className="text-base font-semibold text-white [&>[data-unit]]:text-white/50" />
                    </Part>
                )}
                <Part id="owed" swatch="bg-[#7FA3E0]" label={t("prime.money.owed")}>
                    <Money value={owed} unread={home.isError && owed === null} className="text-base font-semibold text-white [&>[data-unit]]:text-white/50" />
                </Part>
                <Part id="on_road" swatch="bg-[#F2B48A]" label={t("prime.money.onRoad")}>
                    <Money value={onRoad} className="text-base font-semibold text-white [&>[data-unit]]:text-white/50" />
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
                        className="text-[#FFA79C]"
                    >
                        <Money value={diff} className="text-base font-semibold [&>[data-unit]]:text-[#FFA79C]/70" />
                    </Part>
                )}
            </div>
        </section>
    );
}
