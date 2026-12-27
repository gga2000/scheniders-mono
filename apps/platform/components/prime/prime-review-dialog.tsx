"use client";

import { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, FileCheck2, SkipForward, Undo2, X } from "lucide-react";
import { Dialog, DialogClose, DialogDescription, DialogTitle } from "@scheniders/ui";
import { DialogWindowContent } from "@scheniders/ui/dialog";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeStatement, type PrimeStatementEntryView } from "@/hooks/use-prime-statements";
import { primeMoneyPlace } from "@/lib/prime/money-state";
import { primeClosableCount, primePaidButNotDelivered } from "@/lib/prime/statement";
import { primeWhen } from "@/lib/prime/when";
import { cn, formatCount } from "@/lib/utils";
import { PrimeReceivedTick } from "./prime-received-tick";
import { PrimeStatementRows } from "./prime-statement-rows";
import { usePrimeApproval } from "./use-prime-approval";

/** What became of one statement in this review. */
type Step = { id: number; amount: number; result: "approved"; completed: number; importId: string; undone: boolean } | { id: number; amount: number; result: "skipped" };

const primary =
    "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#EFFF00] max-md:bg-[#ffd29a] px-6 text-sm font-bold text-[#1E1E1E] transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:hover:scale-100";
const ghost =
    "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold text-muted transition-colors hover:bg-black/[0.04] hover:text-foreground disabled:opacity-60 dark:hover:bg-white/10";

/**
 * «مراجعة الكشوفات»: the statements nobody approved, one after another. A
 * statement that matches is one tap; one with a difference shows only the
 * parcels that differ. Nothing is approved without being shown, and the last
 * screen lists what was closed with a way back for each.
 */
export function PrimeReviewDialog({
    statements,
    current,
    onClose,
    onOpenDetails,
}: {
    /** The waiting statements as they were when the review started: approving one must not shift the rest. */
    statements: readonly PrimeStatementEntryView[];
    /** The same statements as the list knows them now (a money tick made here shows at once). */
    current: readonly PrimeStatementEntryView[];
    onClose: () => void;
    onOpenDetails: (id: number) => void;
}) {
    const { t } = useLanguage();
    const [queue] = useState(() => [...statements]);
    const [steps, setSteps] = useState<Step[]>([]);
    const at = steps.length;
    const known = queue[at];
    const entry = known ? (current.find((s) => s.id === known.id) ?? known) : null;
    // The next statement is read while this one is looked at, so the step is instant.
    usePrimeStatement(queue[at + 1]?.id ?? null);

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogWindowContent
                data-prime-review-dialog
                className="left-1/2 top-1/2 flex max-h-[min(760px,92vh)] w-[min(760px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-[26px] shadow-2xl"
            >
                <header className="flex shrink-0 flex-col gap-3.5 px-6 pb-4 pt-5">
                    <div className="flex items-center justify-between gap-3">
                        <DialogTitle className="text-[17px] font-bold text-foreground">{t(entry ? "prime.review.title" : "prime.review.doneTitle")}</DialogTitle>
                        <div className="flex items-center gap-2">
                            {entry && <span dir="auto" className="text-[13px] font-semibold text-muted tabular-nums">{t("prime.review.step", { step: at + 1, total: queue.length })}</span>}
                            <DialogClose aria-label={t("common.close")} className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/10">
                                <X className="h-[18px] w-[18px]" aria-hidden="true" />
                            </DialogClose>
                        </div>
                    </div>
                    <DialogDescription className="sr-only">{t("prime.review.intro")}</DialogDescription>
                    <ol aria-hidden="true" className="flex gap-1">
                        {queue.map((s, i) => (
                            <li
                                key={s.id}
                                className={cn(
                                    "h-1.5 flex-1 rounded-full transition-colors duration-300",
                                    steps[i]?.result === "approved" ? "bg-[#2F8F5B]" : steps[i]?.result === "skipped" ? "bg-[#D6D3CE] dark:bg-white/30" : i === at ? "bg-[var(--ink)] dark:bg-white" : "bg-[#EFECE6] dark:bg-white/10",
                                )}
                            />
                        ))}
                    </ol>
                </header>
                {entry ? (
                    <ReviewStep
                        key={entry.id}
                        entry={entry}
                        last={at === queue.length - 1}
                        onDone={(step) => setSteps((s) => [...s, step])}
                        onOpenDetails={() => onOpenDetails(entry.id)}
                    />
                ) : (
                    <ReviewSummary steps={steps} onUndone={(id) => setSteps((s) => s.map((x) => (x.id === id && x.result === "approved" ? { ...x, undone: true } : x)))} onClose={onClose} />
                )}
            </DialogWindowContent>
        </Dialog>
    );
}

function ReviewStep({ entry, last, onDone, onOpenDetails }: { entry: PrimeStatementEntryView; last: boolean; onDone: (step: Step) => void; onOpenDetails: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const payment = usePrimeStatement(entry.id);
    const { approve, approving } = usePrimeApproval();
    const [problem, setProblem] = useState<string | null>(null);

    const statement = payment.data?.statement;
    const summary = statement?.summary;
    const off = summary ? summary.different + summary.unknown : 0;
    const closable = statement ? primeClosableCount(statement.rows) : 0;
    const paidNotDelivered = statement ? statement.rows.filter(primePaidButNotDelivered).length : 0;

    const approveThis = async () => {
        setProblem(null);
        const result = await approve(entry.id);
        if (result.kind === "problem") setProblem(result.text);
        else if (result.kind === "already") onDone({ id: entry.id, amount: entry.amount, result: "skipped" });
        else onDone({ id: entry.id, amount: entry.amount, result: "approved", completed: result.completed, importId: result.importId, undone: false });
    };

    return (
        <>
            <div className="flex min-h-0 flex-1 animate-fade-in flex-col gap-4 overflow-y-auto px-6 pb-5">
                <div className="flex items-end justify-between gap-4">
                    <div dir={dir} className="min-w-0 text-left">
                        <p className="text-[13px] text-muted">
                            {t("prime.cash.payment", { id: entry.id })}
                            {entry.at && (
                                <>
                                    {" "}
                                    · <bdi>{primeWhen(entry.at, t, language)}</bdi>
                                </>
                            )}
                            {summary && (
                                <>
                                    {" "}
                                    · <bdi>{t("prime.cash.parcels", { count: summary.parcels })}</bdi>
                                </>
                            )}
                        </p>
                        <p data-review-amount className="mt-1 text-[40px] font-bold leading-none tracking-tight text-foreground tabular-nums">
                            {formatCount(entry.amount)}
                            <span className="ms-1.5 text-sm font-semibold text-muted">{t("common.iqd")}</span>
                        </p>
                    </div>
                    {summary && (
                        <span
                            data-review-verdict={off > 0 ? "different" : "match"}
                            className={cn(
                                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold",
                                off > 0 ? "bg-[#FEF3E2] text-[#8A4B00] dark:bg-amber-400/15 dark:text-amber-200" : "bg-[#E3F2E9] text-[#165C39] dark:bg-emerald-400/15 dark:text-emerald-200",
                            )}
                        >
                            {off > 0 ? <AlertTriangle className="h-4 w-4" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                            {off > 0 ? t("prime.cash.chipDiff", { count: off }) : t("prime.review.allMatch")}
                        </span>
                    )}
                </div>

                {payment.isPending ? (
                    <div className="h-28 animate-pulse rounded-2xl bg-black/[0.04] dark:bg-white/5" aria-busy="true" />
                ) : payment.isError || !summary || !statement ? (
                    <p dir={dir} className="rounded-2xl bg-[#FAF8F5] p-4 text-left text-sm text-muted dark:bg-white/[0.04]">
                        {t("orders.prime.unreachable")}
                    </p>
                ) : (
                    <>
                        <dl className="grid grid-cols-4 divide-x divide-[#EFECE6] rounded-2xl border border-[#EFECE6] dark:divide-white/10 dark:border-white/10">
                            {[
                                { label: t("prime.cash.collected"), value: formatCount(summary.collect) },
                                { label: t("prime.cash.fees"), value: summary.fees > 0 ? `−${formatCount(summary.fees)}` : "0" },
                                { label: t("prime.cash.paid"), value: formatCount(summary.net) },
                                { label: t("prime.cash.expected"), value: formatCount(summary.net - summary.diff), warn: summary.diff !== 0 },
                            ].map(({ label, value, warn }) => (
                                <div key={label} className="px-4 py-3">
                                    <dt dir={dir} className="text-left text-xs text-muted">
                                        {label}
                                    </dt>
                                    <dd className={cn("mt-0.5 text-base font-bold tabular-nums", warn ? "text-[#8A4B00] dark:text-amber-300" : "text-foreground")}>{value}</dd>
                                </div>
                            ))}
                        </dl>
                        {paidNotDelivered > 0 && (
                            <p role="alert" dir={dir} className="rounded-2xl bg-[#FDF2F1] px-4 py-3 text-left text-sm font-semibold text-[#8F1D13] dark:bg-rose-400/[0.08] dark:text-rose-200">
                                {t("prime.cash.paidNotDelivered", { count: paidNotDelivered })}
                            </p>
                        )}
                        {off > 0 && (
                            <div className="overflow-hidden rounded-2xl border border-[#EFECE6] dark:border-white/10">
                                <PrimeStatementRows paymentId={entry.id} rows={statement.rows} matches="hide" />
                            </div>
                        )}
                        {primeMoneyPlace(entry) !== "prime" && <PrimeReceivedTick entry={entry} parcels={summary.parcels} />}
                    </>
                )}
            </div>
            <footer className="flex shrink-0 items-center gap-3 border-t border-[#EFECE6] px-6 py-4 dark:border-white/10">
                <div dir={dir} className="min-w-0 flex-1 text-left text-[13px]">
                    {problem ? (
                        <p role="alert" className="font-semibold text-[#B42318] dark:text-rose-300">
                            {problem}
                        </p>
                    ) : (
                        summary && (
                            <>
                                <p className="font-semibold text-foreground">{closable > 0 ? t("prime.sheet.closes", { count: closable }) : t("prime.sheet.closesNone")}</p>
                                {off > 0 && <p className="text-xs text-muted">{t("prime.sheet.differentStay", { count: off })}</p>}
                            </>
                        )
                    )}
                </div>
                <button type="button" onClick={onOpenDetails} className={ghost}>
                    {t("prime.review.details")}
                </button>
                <button type="button" data-review-skip disabled={approving} onClick={() => onDone({ id: entry.id, amount: entry.amount, result: "skipped" })} className={ghost}>
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    {t("prime.review.skip")}
                </button>
                <button type="button" data-review-approve disabled={!summary || approving} onClick={approveThis} className={primary}>
                    <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                    {approving ? "…" : t(last ? "prime.review.approveLast" : "prime.review.approveNext")}
                </button>
            </footer>
        </>
    );
}

function ReviewSummary({ steps, onUndone, onClose }: { steps: readonly Step[]; onUndone: (id: number) => void; onClose: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { undo, undoing } = usePrimeApproval();
    const [busy, setBusy] = useState<number | null>(null);
    const approved = steps.filter((s) => s.result === "approved" && !s.undone);
    const orders = approved.reduce((sum, s) => sum + (s.result === "approved" ? s.completed : 0), 0);
    const money = approved.reduce((sum, s) => sum + s.amount, 0);

    return (
        <>
            <div className="flex min-h-0 flex-1 animate-fade-in flex-col gap-4 overflow-y-auto px-6 pb-5">
                <div className="flex items-center gap-4 rounded-2xl bg-[var(--ink)] px-5 py-4 text-white dark:bg-white/[0.06]">
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFFF00] max-md:bg-[#ffd29a] text-[#1E1E1E]">
                        <Check className="h-5 w-5" />
                    </span>
                    <div dir={dir} className="min-w-0 flex-1 text-left">
                        <p className="text-base font-bold">{approved.length > 0 ? t("prime.review.doneStatements", { count: approved.length }) : t("prime.review.doneNone")}</p>
                        {orders > 0 && <p className="mt-0.5 text-[13px] text-white/60">{t("prime.cash.approvedDone", { count: orders })}</p>}
                    </div>
                    {money > 0 && (
                        <b dir={dir} className="shrink-0 text-2xl tabular-nums">
                            {formatCount(money)}
                            <span className="ms-1 text-xs font-semibold text-white/50">{t("common.iqd")}</span>
                        </b>
                    )}
                </div>
                <ul className="flex flex-col">
                    {steps.map((step) => (
                        <li key={step.id} data-review-result={step.result} className="flex min-h-[52px] items-center gap-3 border-t border-[#EFECE6] first:border-t-0 dark:border-white/10">
                            <span
                                aria-hidden="true"
                                className={cn(
                                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                                    step.result === "approved" && !step.undone ? "bg-[#E3F2E9] text-[#165C39] dark:bg-emerald-400/15 dark:text-emerald-200" : "bg-[#F1EFEA] text-[#4A4A4A] dark:bg-white/10 dark:text-white/70",
                                )}
                            >
                                {step.result === "approved" ? step.undone ? <Undo2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" /> : <SkipForward className="h-3.5 w-3.5" />}
                            </span>
                            <span dir={dir} className="min-w-0 flex-1 text-left text-sm text-foreground">
                                <b>{t("prime.cash.payment", { id: step.id })}</b>
                                <span className="text-muted">
                                    {" · "}
                                    {step.result === "skipped" ? t("prime.review.skipped") : step.undone ? t("prime.review.undone") : step.completed > 0 ? t("prime.review.closed", { count: step.completed }) : t("prime.undo.checked")}
                                </span>
                            </span>
                            <span className="text-sm font-semibold tabular-nums text-foreground">{formatCount(step.amount)}</span>
                            <span className="flex w-[88px] justify-end">
                                {step.result === "approved" && !step.undone && (
                                    <button
                                        type="button"
                                        data-review-undo={step.id}
                                        disabled={undoing}
                                        onClick={async () => {
                                            setBusy(step.id);
                                            if (await undo(step.importId)) onUndone(step.id);
                                            setBusy(null);
                                        }}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted transition-colors hover:bg-black/[0.04] hover:text-foreground disabled:opacity-60 dark:hover:bg-white/10"
                                    >
                                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        {busy === step.id ? "…" : t("prime.undo.button")}
                                    </button>
                                )}
                            </span>
                        </li>
                    ))}
                </ul>
            </div>
            <footer className="flex shrink-0 justify-end border-t border-[#EFECE6] px-6 py-4 dark:border-white/10">
                <button type="button" onClick={onClose} className={primary}>
                    {t("prime.review.close")}
                </button>
            </footer>
        </>
    );
}
