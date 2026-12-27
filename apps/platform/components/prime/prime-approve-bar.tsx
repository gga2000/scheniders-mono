"use client";

import { useState, type ReactNode } from "react";
import { Check, FileCheck2, Undo2 } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeApprovalView } from "@/hooks/use-prime-statements";
import { toast } from "@/hooks/use-toast";
import { primeWhen } from "@/lib/prime/when";
import { usePrimeApproval } from "./use-prime-approval";

const bright = "inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#EFFF00] max-md:bg-[#ffd29a] px-5 text-[13px] font-bold text-[#1E1E1E] transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 disabled:hover:scale-100";
const quiet = "inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-60";

/**
 * The statement's one decision, always in reach at the bottom of the screen:
 * how many orders approving closes, the approval in two steps, and once it is
 * closed when that happened, with the way back.
 */
export function PrimeApproveBar({ paymentId, approval, closable, different }: { paymentId: number; approval: PrimeApprovalView | null; closable: number; different: number }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { approve: approveAgain, approveWithUndo, undo, approving, undoing } = usePrimeApproval();
    const [asking, setAsking] = useState(false);
    const [askingRest, setAskingRest] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const busy = approving || undoing;

    const run = async (work: () => Promise<string | null>) => {
        setProblem(null);
        setProblem(await work());
        setAsking(false);
        setAskingRest(false);
    };
    // The orders a first approval left open, settled since. Undo takes the whole payment back, so no quick undo is offered here.
    const approveRest = () =>
        run(async () => {
            const result = await approveAgain(paymentId);
            if (result.kind === "problem") return result.text;
            if (result.kind === "approved") toast.success(t("prime.cash.approvedDone", { count: result.completed }));
            return null;
        });
    const approve = () =>
        run(async () => {
            const result = await approveWithUndo(paymentId);
            return result.kind === "problem" ? result.text : null;
        });
    const takeBack = (importId: string) =>
        run(async () => {
            await undo(importId);
            return null;
        });

    let title: ReactNode;
    let detail: ReactNode = null;
    let buttons: ReactNode = null;
    const confirm = (label: string, onYes: () => void) => (
        <>
            <button type="button" disabled={busy} onClick={() => { setAsking(false); setAskingRest(false); }} className={quiet}>
                {t("prime.cash.cancel")}
            </button>
            <button type="button" disabled={busy} onClick={onYes} className={bright}>
                {busy ? "…" : label}
            </button>
        </>
    );

    if (approval === null) {
        title = closable > 0 ? t(asking ? "prime.cash.confirmApprove" : "prime.sheet.closes", { count: closable }) : t("prime.sheet.closesNone");
        detail = different > 0 ? t("prime.sheet.differentStay", { count: different }) : null;
        buttons = asking ? (
            confirm(t("prime.cash.confirm"), approve)
        ) : (
            <button type="button" onClick={() => setAsking(true)} className={bright}>
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                {closable > 0 ? t("prime.cash.approve", { count: closable }) : t("prime.sheet.markChecked")}
            </button>
        );
    } else if (approval.source === "pdf") {
        title = t("prime.cash.pdfOn", { when: primeWhen(approval.at, t, language) });
    } else if (askingRest) {
        title = t("prime.cash.confirmApprove", { count: closable });
        buttons = confirm(t("prime.cash.confirm"), approveRest);
    } else {
        title = asking ? t("prime.undo.ask", { count: approval.closed }) : t("prime.cash.approvedOn", { when: primeWhen(approval.at, t, language) });
        buttons = asking ? (
            confirm(t("prime.undo.yes"), () => takeBack(approval.importId))
        ) : (
            <>
                <button type="button" onClick={() => setAsking(true)} className={quiet}>
                    <Undo2 className="h-4 w-4" aria-hidden="true" />
                    {t("prime.undo.button")}
                </button>
                {closable > 0 && (
                    <button type="button" onClick={() => setAskingRest(true)} className={bright}>
                        <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                        {t("prime.cash.approve", { count: closable })}
                    </button>
                )}
            </>
        );
    }

    return (
        <div data-prime-approve-bar={approval ? "closed" : "open"} className="sticky bottom-4 z-20 flex min-h-[64px] items-center gap-4 rounded-[20px] bg-[var(--ink)] py-3 pl-5 pr-3 text-white shadow-[0_12px_32px_rgba(30,30,30,0.22)] dark:bg-[#181818] dark:ring-1 dark:ring-white/10">
            {approval && (
                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#9ED5B4] text-[#0E3A22]">
                    <Check className="h-4 w-4" />
                </span>
            )}
            <div dir={dir} className="min-w-0 flex-1 text-left">
                <p className="text-sm font-semibold">{title}</p>
                {problem ? (
                    <p role="alert" className="mt-0.5 text-xs font-semibold text-[#FFA79C]">
                        {problem}
                    </p>
                ) : (
                    detail && <p className="mt-0.5 text-xs text-white/60">{detail}</p>
                )}
            </div>
            {buttons}
        </div>
    );
}
