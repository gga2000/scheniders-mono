"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Download, MessageSquareText, Printer } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStoreName } from "@/hooks/use-store-name";
import { usePrimeStatement, type PrimeStatementEntryView } from "@/hooks/use-prime-statements";
import { downloadCsv } from "@/lib/export-utils";
import { formatBaghdadDate } from "@/lib/customer-format";
import { primeDifferencesDraft, primeDifferencesTicketOrder } from "@/lib/prime/differences-draft";
import { primePaymentPrintPage } from "@/lib/prime/payment-print";
import { primeClosableCount, primePaidButNotDelivered } from "@/lib/prime/statement";
import { primePrintDocument } from "@/lib/prime/statement-print";
import { primeWhen } from "@/lib/prime/when";
import { printHtmlDocument } from "@/lib/print-html";
import type { PrimeTicketDraft } from "@/lib/prime/ticket-drafts";
import { cn } from "@/lib/utils";
import { PrimeApproveBar } from "./prime-approve-bar";
import { PrimeReceivedTick } from "./prime-received-tick";
import { PrimeStatementRows } from "./prime-statement-rows";

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const KIND_ORDER = { different: 0, unknown: 1, match: 2 } as const;

function HeaderButton({ icon, onClick, children }: { icon: ReactNode; onClick: () => void; children: ReactNode }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#E7E5E4] bg-white px-4 text-[13px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#FAF8F5] dark:border-white/10 dark:bg-transparent dark:text-white dark:hover:bg-white/5"
        >
            {icon}
            {children}
        </button>
    );
}

/**
 * One Prime payment against our books, read like a bank statement: what
 * Prime collected, its fees, what it paid and what we expected; whether the
 * money arrived; the parcels that differ pinned on top with a way to settle
 * each, or one ticket about all of them; and the approval that closes the
 * matching orders as paid, always in reach at the bottom.
 */
export function PrimePaymentDetail({
    paymentId,
    entry,
    onAskPrime,
}: {
    paymentId: number;
    /** The payment as the list knows it; null when Prime's list no longer carries it. */
    entry: PrimeStatementEntryView | null;
    onAskPrime: (orderId: string, draft: PrimeTicketDraft, label: string) => void;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const shop = useStoreName(tenantId);
    const payment = usePrimeStatement(paymentId);

    if (payment.isPending) return <div className="h-72 animate-pulse rounded-[22px] bg-[var(--card-bg)]" aria-busy="true" />;
    if (payment.isError || !payment.data) {
        return <p className="rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-sm text-muted">{t("orders.prime.unreachable")}</p>;
    }

    const { statement, approval } = payment.data;
    const { summary } = statement;
    const rows = [...statement.rows].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
    const expected = summary.net - summary.diff;
    const off = summary.different + summary.unknown;
    const paidNotDelivered = statement.rows.filter(primePaidButNotDelivered).length;
    const ticketOrder = summary.different > 0 ? primeDifferencesTicketOrder(rows) : null;

    const exportCsv = () =>
        downloadCsv(
            [
                t("prime.cash.csv.order"),
                t("prime.cash.csv.customer"),
                t("prime.cash.csv.case"),
                t("prime.cash.colExpected"),
                t("prime.cash.colCollected"),
                t("prime.cash.colFee"),
                t("prime.cash.csv.paid"),
                t("prime.cash.csv.difference"),
                t("prime.cash.csv.result"),
            ],
            rows.map((r) => [
                r.ours?.orderNumber ?? r.receipt ?? "",
                r.ours?.customerName ?? "",
                r.caseId ?? "",
                r.ours?.collect ?? "",
                r.primeCollect,
                r.primeFee,
                r.primeNet,
                r.diff ?? "",
                t(`prime.page.kind.${r.kind}`),
            ]),
            `prime-payment-${paymentId}`,
        );

    const print = () =>
        printHtmlDocument(
            primePrintDocument(
                primePaymentPrintPage({ paymentId, entry, statement: { rows, summary }, approval, shop: shop.data ?? "", printedAt: new Date().toISOString() }, { t, language, day: (iso) => formatBaghdadDate(iso, language) }),
            ),
        );

    return (
        <div className="flex min-w-0 flex-col gap-3">
            <section className="min-w-0 rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)]">
                <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
                    <div dir={dir} className="min-w-0 text-left">
                        <h2 className="text-[17px] font-bold text-foreground">{t("prime.cash.payment", { id: paymentId })}</h2>
                        <p className="mt-0.5 text-xs text-muted">
                            {entry?.at && (
                                <>
                                    <bdi>{primeWhen(entry.at, t, language)}</bdi> ·{" "}
                                </>
                            )}
                            <bdi>{t("prime.cash.parcels", { count: summary.parcels })}</bdi>
                            {entry?.remarks && (
                                <>
                                    {" "}
                                    · <bdi>{entry.remarks}</bdi>
                                </>
                            )}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <HeaderButton icon={<Printer className="h-4 w-4" aria-hidden="true" />} onClick={print}>
                            {t("prime.sheet.print")}
                        </HeaderButton>
                        <HeaderButton icon={<Download className="h-4 w-4" aria-hidden="true" />} onClick={exportCsv}>
                            {t("prime.cash.export")}
                        </HeaderButton>
                    </div>
                </header>

                <div className="grid grid-cols-4 gap-3 p-5">
                    {[
                        { label: t("prime.cash.collected"), value: amount.format(summary.collect) },
                        { label: t("prime.cash.fees"), value: summary.fees > 0 ? `−${amount.format(summary.fees)}` : "0" },
                        { label: t("prime.cash.paid"), value: amount.format(summary.net) },
                        { label: t("prime.cash.expected"), value: amount.format(expected), warn: summary.diff !== 0 },
                    ].map(({ label, value, warn }) => (
                        <div key={label}>
                            <span dir={dir} className="block text-left text-xs text-muted">
                                {label}
                            </span>
                            <b className={cn("text-[22px] tabular-nums", warn ? "text-[#8A4B00] dark:text-amber-300" : "text-foreground")}>{value}</b>
                        </div>
                    ))}
                </div>

                {entry && <PrimeReceivedTick key={entry.id} entry={entry} parcels={summary.parcels} className="mx-5 mb-3" />}

                <div
                    className={cn(
                        "mx-5 mb-4 flex items-center gap-2.5 rounded-[14px] border px-4 py-3 text-sm",
                        off > 0
                            ? "border-[#E9C8A0] bg-[#FFFBF5] text-[#5C3200] dark:border-amber-400/30 dark:bg-amber-400/[0.06] dark:text-amber-100"
                            : "border-[#BFE3CC] bg-[#F3F8F5] text-[#165C39] dark:border-emerald-400/30 dark:bg-emerald-400/[0.06] dark:text-emerald-100",
                    )}
                >
                    {off > 0 ? <AlertTriangle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" /> : <CheckCircle2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />}
                    <p dir={dir} className="min-w-0 flex-1 text-left">
                        {off === 0 ? (
                            <b>{t("prime.cash.allMatch", { count: summary.parcels })}</b>
                        ) : (
                            <>
                                <b>{t("prime.cash.someMatch", { count: summary.matched })}</b>{" "}
                                {summary.different > 0 && t("prime.cash.difference", { amount: amount.format(Math.abs(summary.diff)), count: summary.different })}{" "}
                                {summary.unknown > 0 && t("prime.cash.notOurs", { count: summary.unknown })}
                            </>
                        )}
                    </p>
                    {ticketOrder && (
                        <button
                            type="button"
                            data-prime-one-ticket
                            onClick={() => onAskPrime(ticketOrder.orderId, primeDifferencesDraft(rows, paymentId, t), ticketOrder.label)}
                            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-[#315EA8] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1F3F75]"
                        >
                            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                            {t("prime.sheet.oneTicket", { count: summary.different })}
                        </button>
                    )}
                </div>

                {paidNotDelivered > 0 && (
                    <div data-paid-not-delivered-banner role="alert" className="mx-5 mb-4 flex items-center gap-2.5 rounded-[14px] border border-[#F2B8B2] bg-[#FDF2F1] px-4 py-3 text-sm font-semibold text-[#8F1D13] dark:border-rose-400/30 dark:bg-rose-400/[0.06] dark:text-rose-200">
                        <AlertTriangle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                        <p dir={dir} className="text-left">{t("prime.cash.paidNotDelivered", { count: paidNotDelivered })}</p>
                    </div>
                )}

                <PrimeStatementRows key={paymentId} paymentId={paymentId} rows={rows} onAskPrime={onAskPrime} />
            </section>
            <PrimeApproveBar key={paymentId} paymentId={paymentId} approval={approval} closable={primeClosableCount(statement.rows)} different={off} />
        </div>
    );
}
