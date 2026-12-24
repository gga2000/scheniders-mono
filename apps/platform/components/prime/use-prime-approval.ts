import { useLanguage } from "@/hooks/use-language";
import { usePrimeApprovalUndo, usePrimeStatementAction } from "@/hooks/use-prime-statements";
import { dismissToast, toast } from "@/hooks/use-toast";
import { useActionProblem } from "./use-action-problem";

/** How long «تراجع» stays in reach after an approval; the statement itself keeps it afterwards. */
const UNDO_MS = 20_000;

export type PrimeApproveResult = { kind: "approved"; completed: number; importId: string } | { kind: "already" } | { kind: "problem"; text: string };

/**
 * Approving a Prime statement and taking the approval back, said the same
 * way wherever it is pressed (the card, the statement, the review).
 */
export function usePrimeApproval() {
    const { t } = useLanguage();
    const action = usePrimeStatementAction();
    const rollback = usePrimeApprovalUndo();
    const problemOf = useActionProblem();

    /** Puts the approval's orders back as they were. True when it worked. */
    const undo = async (importId: string): Promise<boolean> => {
        try {
            const { restored, changedSince } = await rollback.mutateAsync(importId);
            toast.success(t("prime.undo.done", { count: restored }), changedSince > 0 ? t("prime.undo.changed", { count: changedSince }) : undefined);
            return true;
        } catch {
            toast.error(t("prime.undo.failed"));
            return false;
        }
    };

    const approve = async (id: number): Promise<PrimeApproveResult> => {
        try {
            const answer = await action.mutateAsync({ action: "approve", id });
            const problem = problemOf(answer);
            if (problem) return { kind: "problem", text: problem };
            if (answer.success && answer.outcome.kind === "approved") return { kind: "approved", completed: answer.outcome.completed, importId: answer.outcome.importId };
            return { kind: "already" };
        } catch {
            return { kind: "problem", text: t("prime.cash.error.failed") };
        }
    };

    /** Approves, then keeps a bar with «تراجع» on screen for a short while. */
    const approveWithUndo = async (id: number): Promise<PrimeApproveResult> => {
        const result = await approve(id);
        if (result.kind === "approved") {
            const bar: string = toast.success(result.completed > 0 ? t("prime.cash.approvedDone", { count: result.completed }) : t("prime.undo.checked"), {
                duration: UNDO_MS,
                action: {
                    label: t("prime.undo.button"),
                    onClick: () => {
                        dismissToast(bar);
                        void undo(result.importId);
                    },
                },
            });
        }
        return result;
    };

    return { approve, approveWithUndo, undo, approving: action.isPending, undoing: rollback.isPending };
}
