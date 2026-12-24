"use client";

import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeStatement, usePrimeStatements } from "@/hooks/use-prime-statements";
import { PrimeReadError } from "@/lib/prime/read-error";
import { primeClosableCount, primePaidButNotDelivered } from "@/lib/prime/statement";
import { usePrimeApproval } from "./use-prime-approval";

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const light = "inline-flex h-[42px] items-center justify-center rounded-full bg-[var(--ink)] px-4 text-[13px] font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-60 dark:bg-white dark:text-[var(--ink)]";
const ghost = "inline-flex h-[42px] items-center justify-center rounded-full border border-[var(--card-border)] px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-black/[0.04] disabled:opacity-60 dark:hover:bg-white/10";

/**
 * «الكشف الجديد»: Prime's newest payment that the store has not approved, in
 * plain words (how many parcels, how many match, the difference), with the
 * same two-step approval the statement page has. Gone once the newest
 * payment is approved: a bar with the way back stays for a short while.
 */
export function PrimeStatementCard({ onOpen }: { onOpen: (id: number) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const statements = usePrimeStatements(true);
    const { approveWithUndo, approving } = usePrimeApproval();
    const [confirming, setConfirming] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const answer = statements.data;
    const entry = answer?.connected ? answer.statements[0] : undefined;
    const latest = answer?.connected ? answer.latest : null;
    // The rows say how many parcels the approval can still close.
    const payment = usePrimeStatement(entry && latest && entry.approval === null ? entry.id : null);
    const closable = payment.data ? primeClosableCount(payment.data.statement.rows) : 0;

    const paidNotDelivered = payment.data?.statement.rows.filter(primePaidButNotDelivered).length ?? 0;

    if (answer?.connected && (!entry || entry.approval !== null)) return null;

    const approve = async () => {
        if (!entry) return;
        setProblem(null);
        const result = await approveWithUndo(entry.id);
        if (result.kind === "problem") setProblem(result.text);
        setConfirming(false);
    };

    const off = latest ? latest.summary.different + latest.summary.unknown : 0;
    return (
        <section className="flex flex-col gap-3.5 rounded-[22px] bg-[var(--card-bg)] shadow-[var(--card-shadow)] p-5 text-foreground">
            <div className="flex items-center justify-between gap-3">
                <h2 className="font-bold text-foreground">{t("prime.page.newStatement")}</h2>
                {latest && (
                    <span
                        className={
                            off > 0
                                ? "inline-flex h-[26px] items-center rounded-full bg-[#FEF3E2] px-2.5 text-xs font-bold text-[#8A4B00] dark:bg-amber-400/15 dark:text-amber-200"
                                : "inline-flex h-[26px] items-center rounded-full bg-[#E3F2E9] px-2.5 text-xs font-bold text-[#165C39] dark:bg-emerald-400/15 dark:text-emerald-200"
                        }
                    >
                        {off > 0 ? t("prime.page.statementDiff") : t("prime.page.statementMatch")}
                    </span>
                )}
            </div>
            {statements.isPending ? (
                <div className="h-16 animate-pulse rounded-xl bg-black/[0.04] dark:bg-white/10" aria-busy="true" />
            ) : statements.isError ? (
                <p className="text-sm text-muted">
                    {/* "Try in a minute" only when Prime is silent; a refusal does not pass in a minute. */}
                    {statements.error instanceof PrimeReadError && statements.error.reason === "prime_unreachable" ? t("orders.prime.unreachable") : t("prime.page.statementsUnread")}
                </p>
            ) : !entry || !latest ? (
                <p dir={dir} className="text-left text-sm text-muted">
                    {t("prime.page.noStatements")}
                </p>
            ) : (
                <>
                    {/* Amount first on its own line, then the payment line: the side column is narrow (round 1). */}
                    <div className="flex flex-col gap-1">
                        <b dir={dir} data-statement-amount className="whitespace-nowrap text-left text-[28px] leading-tight tabular-nums text-foreground">
                            {amount.format(entry.amount)}
                            <span className="ms-1 text-xs font-semibold text-muted">{t("common.iqd")}</span>
                        </b>
                        <span dir={dir} className="text-left text-[13px] text-muted">
                            {t("prime.page.statementLine", { id: entry.id, parcels: latest.summary.parcels })}
                        </span>
                    </div>
                    <p dir={dir} className="text-left text-[13px] leading-relaxed text-foreground/80">
                        {latest.summary.diff === 0
                            ? t("prime.page.statementPlainSame", { count: latest.summary.parcels, matched: latest.summary.matched })
                            : t("prime.page.statementPlain", { count: latest.summary.parcels, matched: latest.summary.matched, amount: amount.format(Math.abs(latest.summary.diff)) })}
                    </p>
                    {paidNotDelivered > 0 && (
                        <p data-paid-not-delivered role="alert" dir={dir} className="text-left text-xs font-semibold text-[#B42318] dark:text-rose-300">
                            {t("prime.cash.paidNotDelivered", { count: paidNotDelivered })}
                        </p>
                    )}
                    {problem && (
                        <p role="alert" dir={dir} className="text-left text-xs font-semibold text-[#B42318] dark:text-rose-300">
                            {problem}
                        </p>
                    )}
                    {entry.approval === null &&
                        (confirming ? (
                            <div className="flex flex-col gap-2">
                                <span dir={dir} className="text-left text-[13px] font-semibold">
                                    {t("prime.cash.confirmApprove", { count: closable })}
                                </span>
                                <div className="flex gap-2">
                                    <button type="button" disabled={approving} onClick={approve} className={light}>
                                        {approving ? "…" : t("prime.cash.confirm")}
                                    </button>
                                    <button type="button" onClick={() => setConfirming(false)} className={ghost}>
                                        {t("prime.cash.cancel")}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex gap-2">
                                <button type="button" disabled={closable === 0 || payment.isPending} onClick={() => setConfirming(true)} className={light}>
                                    {t("prime.cash.approve", { count: closable })}
                                </button>
                                <button type="button" onClick={() => onOpen(entry.id)} className={ghost}>
                                    {t("prime.page.openStatement")}
                                </button>
                            </div>
                        ))}
                </>
            )}
        </section>
    );
}
