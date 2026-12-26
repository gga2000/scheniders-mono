"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeStatementAction, type PrimeStatementRowView } from "@/hooks/use-prime-statements";
import { toast } from "@/hooks/use-toast";
import { primeCollectDiffers, primeFeeDiffers, primePaidButNotDelivered } from "@/lib/prime/statement";
import { PRIME_TICKET_SUBJECT, type PrimeTicketDraft } from "@/lib/prime/ticket-drafts";
import { cn } from "@/lib/utils";
import { useActionProblem } from "./use-action-problem";

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const chip = "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold";
const small =
    "inline-flex h-[34px] items-center justify-center whitespace-nowrap rounded-full border border-[#E7E5E4] bg-white px-3.5 text-[13px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#FAF8F5] disabled:opacity-60 dark:hover:bg-white/10 dark:border-white/10 dark:bg-transparent dark:text-white";

/** «6,750−» with a real minus, a plus when Prime paid more, nothing on a match. */
function signed(diff: number): string {
    return `${diff > 0 ? "+" : "−"}${amount.format(Math.abs(diff))}`;
}

/**
 * A statement's parcels as a bank statement reads: what needs a decision is
 * pinned on top with its difference and the way to settle it (accept Prime's
 * price or its fee, or ask Prime about the fee), the matching ones fold under one line.
 */
export function PrimeStatementRows({
    paymentId,
    rows,
    onAskPrime,
    matches = "fold",
}: {
    paymentId: number;
    rows: readonly PrimeStatementRowView[];
    /** Opens a drafted ticket about one parcel; without it the fee rows only say they differ. */
    onAskPrime?: (orderId: string, draft: PrimeTicketDraft, label: string) => void;
    /** `hide` keeps the matching parcels out altogether (the quick review). */
    matches?: "fold" | "hide";
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const action = usePrimeStatementAction();
    const problemOf = useActionProblem();
    const [busyOrder, setBusyOrder] = useState<string | null>(null);

    const off = [...rows.filter((r) => r.kind === "different"), ...rows.filter((r) => r.kind === "unknown")];
    const matched = rows.filter((r) => r.kind === "match");
    // With nothing to settle the matching parcels are the statement, so they start open.
    const [openPick, setOpen] = useState<boolean | null>(null);
    const open = openPick ?? off.length === 0;

    const accept = async (what: "accept_price" | "accept_fee", orderId: string) => {
        setBusyOrder(orderId);
        try {
            const answer = await action.mutateAsync({ action: what, id: paymentId, orderId });
            const problem = problemOf(answer);
            if (problem) toast.error(problem);
            else if (answer.success && answer.outcome.kind === "accepted") toast.success(t("prime.cash.priceAccepted", { price: amount.format(answer.outcome.price) }));
            else if (answer.success && answer.outcome.kind === "fee_accepted") toast.success(t("prime.cash.feeAccepted", { fee: amount.format(answer.outcome.fee) }));
        } catch {
            toast.error(t("prime.cash.error.failed"));
        } finally {
            setBusyOrder(null);
        }
    };

    const settle = (row: PrimeStatementRowView) => {
        const ours = row.ours;
        if (primePaidButNotDelivered(row)) {
            return (
                <span data-paid-not-delivered className={cn(chip, "bg-[#FDE8E6] text-[#8F1D13] dark:bg-rose-400/15 dark:text-rose-200")}>
                    {t("prime.cash.paidNotDeliveredChip")}
                </span>
            );
        }
        if (row.kind === "match") return <span className={cn(chip, "bg-[#E3F2E9] text-[#165C39] dark:bg-emerald-400/15 dark:text-emerald-200")}>{t("prime.page.kind.match")}</span>;
        if (row.kind === "unknown" || !ours) return <span className={cn(chip, "bg-[#F1EFEA] text-[#4A4A4A] dark:bg-white/10 dark:text-white/70")}>{t("prime.cash.notOursChip")}</span>;
        if (primeCollectDiffers(row)) {
            return (
                <button type="button" disabled={action.isPending} onClick={() => accept("accept_price", ours.orderId)} className={small}>
                    {busyOrder === ours.orderId ? "…" : t("prime.cash.acceptPrice")}
                </button>
            );
        }
        if (primeFeeDiffers(row) && ours.linked) {
            return (
                <span className="inline-flex items-center gap-1.5">
                    {onAskPrime && (
                        <button
                            type="button"
                            onClick={() =>
                                onAskPrime(
                                    ours.orderId,
                                    {
                                        text: t("prime.cash.ticketDraft", { payment: paymentId, fee: amount.format(row.primeFee), expected: amount.format(ours.fee ?? 0) }),
                                        subject: PRIME_TICKET_SUBJECT.amount,
                                    },
                                    [ours.customerName, ours.orderNumber].filter(Boolean).join(" · "),
                                )
                            }
                            className={small}
                        >
                            {t("prime.page.askPrime")}
                        </button>
                    )}
                    <button type="button" disabled={action.isPending} onClick={() => accept("accept_fee", ours.orderId)} className={small}>
                        {busyOrder === ours.orderId ? "…" : t("prime.cash.acceptFee")}
                    </button>
                </span>
            );
        }
        return <span className={cn(chip, "bg-[#FEF3E2] text-[#8A4B00] dark:bg-amber-400/15 dark:text-amber-200")}>{t("prime.page.kind.different")}</span>;
    };

    const line = (row: PrimeStatementRowView, i: number) => {
        const ours = row.ours;
        return (
            <tr
                key={`${row.caseId ?? row.receipt ?? "row"}-${i}`}
                data-statement-row={row.kind}
                className={cn("h-14 border-t border-[#EFECE6] dark:border-white/10", row.kind === "different" && "bg-[#FFFBF5] dark:bg-amber-400/[0.04]")}
            >
                <td className="px-5">
                    <span className="block font-semibold text-foreground">{ours?.customerName || ours?.orderNumber || row.receipt || "—"}</span>
                    <span className="block text-xs text-muted tabular-nums">{ours?.orderNumber ?? row.receipt ?? ""}</span>
                </td>
                <td className="px-3 text-right tabular-nums">{ours?.collect == null ? "—" : amount.format(ours.collect)}</td>
                <td className={cn("px-3 text-right tabular-nums", primeCollectDiffers(row) && "font-bold text-[#8A4B00] dark:text-amber-300")}>{amount.format(row.primeCollect)}</td>
                <td className={cn("px-3 text-right tabular-nums", primeFeeDiffers(row) && "font-bold text-[#8A4B00] dark:text-amber-300")}>{amount.format(row.primeFee)}</td>
                <td className={cn("px-3 text-right tabular-nums", row.diff ? (row.diff < 0 ? "font-bold text-[#B42318] dark:text-rose-300" : "font-bold text-[#165C39] dark:text-emerald-300") : "text-muted")}>
                    {row.diff ? signed(row.diff) : "—"}
                </td>
                <td className="px-5 text-right">{settle(row)}</td>
            </tr>
        );
    };

    return (
        <table className="w-full text-sm">
            <thead>
                <tr className="bg-[#FAF8F5] text-left text-xs text-muted dark:bg-white/[0.03]">
                    <th className="h-10 px-5 font-medium">{t("prime.page.order")}</th>
                    <th className="h-10 px-3 text-right font-medium">{t("prime.cash.colExpected")}</th>
                    <th className="h-10 px-3 text-right font-medium">{t("prime.cash.colCollected")}</th>
                    <th className="h-10 px-3 text-right font-medium">{t("prime.cash.colFee")}</th>
                    <th className="h-10 px-3 text-right font-medium">{t("prime.cash.csv.difference")}</th>
                    <th className="h-10 w-[180px] px-5 font-medium" />
                </tr>
            </thead>
            {off.length > 0 && <tbody>{off.map(line)}</tbody>}
            {matches === "fold" && matched.length > 0 && (
                <tbody>
                    <tr className="border-t border-[#EFECE6] dark:border-white/10">
                        <td colSpan={6} className="p-0">
                            <button
                                type="button"
                                data-statement-matched
                                aria-expanded={open}
                                onClick={() => setOpen(!open)}
                                className="flex h-11 w-full items-center justify-between gap-3 px-5 text-[13px] font-semibold text-[#165C39] transition-colors hover:bg-[#F3F8F5] dark:text-emerald-200 dark:hover:bg-emerald-400/[0.06]"
                            >
                                <span dir={dir}>{t("prime.cash.someMatch", { count: matched.length })}</span>
                                <span className="inline-flex items-center gap-1.5 text-muted">
                                    {t(open ? "prime.sheet.hide" : "prime.sheet.show")}
                                    <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
                                </span>
                            </button>
                        </td>
                    </tr>
                    {open && matched.map(line)}
                </tbody>
            )}
        </table>
    );
}
