import type { PrimeReceived } from "@/lib/prime/money-state";
import type { PrimeMonthParcel, PrimeMonthReport } from "@/lib/prime/month-report";
import { primeMonthOutcome } from "@/lib/prime/month-report";
import type { PrimeStatement } from "@/lib/prime/statement";
import type { PrimePrintPage } from "@/lib/prime/statement-print";

interface PrintWords {
    t: (key: string, vars?: Record<string, string | number>) => string;
    language: string;
    /** An instant as its Baghdad day in the reader's language. */
    day: (iso: string) => string;
}

const noon = (day: string) => `${day}T12:00:00+03:00`;

/** One Prime payment as the accountant's page: its date and state, the four totals, and every parcel. */
export function primePaymentPrintPage(
    {
        paymentId,
        entry,
        statement,
        approval,
        shop,
        printedAt,
    }: {
        paymentId: number;
        entry: { at: string | null; amount: number; confirmed: boolean; received: PrimeReceived | null } | null;
        statement: PrimeStatement;
        approval: { at: string } | null;
        shop: string;
        printedAt: string;
    },
    { t, language, day }: PrintWords,
): PrimePrintPage {
    const { rows, summary } = statement;
    const received = entry?.received ?? null;
    return {
        language,
        shop,
        title: t("prime.print.paymentTitle", { id: paymentId }),
        facts: [
            ...(entry?.at ? [{ label: t("prime.print.paidOn"), value: day(entry.at) }] : []),
            { label: t("prime.print.parcels"), value: String(summary.parcels) },
            { label: t("prime.print.approved"), value: approval ? day(approval.at) : t("prime.print.notYet") },
            {
                label: t("prime.print.received"),
                value: received ? `${day(noon(received.on))} · ${t(`prime.received.method.${received.method}`)}` : t(entry?.confirmed ? "prime.print.receivedPrime" : "prime.print.notYet"),
            },
        ],
        totals: [
            { label: t("prime.cash.collected"), amount: summary.collect },
            { label: t("prime.cash.fees"), amount: summary.fees },
            { label: t("prime.cash.paid"), amount: summary.net },
            { label: t("prime.cash.csv.difference"), amount: summary.diff },
        ],
        tables: [
            {
                columns: [
                    { label: t("prime.cash.csv.order") },
                    { label: t("prime.cash.csv.customer") },
                    { label: t("prime.cash.csv.case") },
                    { label: t("prime.cash.colExpected"), money: true, sum: true },
                    { label: t("prime.cash.colCollected"), money: true, sum: true },
                    { label: t("prime.cash.colFee"), money: true, sum: true },
                    { label: t("prime.cash.csv.paid"), money: true, sum: true },
                    { label: t("prime.cash.csv.difference"), money: true, sum: true },
                ],
                rows: rows.map((r) => [r.ours?.orderNumber ?? r.receipt, r.ours?.customerName ?? null, r.caseId === null ? null : String(r.caseId), r.ours?.collect ?? null, r.primeCollect, r.primeFee, r.primeNet, r.diff || null]),
                totalLabel: t("prime.print.total"),
            },
        ],
        foot: t("prime.print.foot", { day: day(printedAt) }),
        currency: t("common.iqd"),
    };
}

/** One month of Prime parcels as the accountant's page, with the payments Prime made in it when they are all known. */
export function primeMonthPrintPage(
    {
        monthName,
        report,
        parcels,
        payments,
        shop,
        printedAt,
    }: {
        monthName: string;
        report: PrimeMonthReport;
        parcels: readonly PrimeMonthParcel[];
        /** The month's payments, or null when Prime's list does not reach back that far. */
        payments: readonly { id: number; at: string | null; amount: number }[] | null;
        shop: string;
        printedAt: string;
    },
    { t, language, day }: PrintWords,
): PrimePrintPage {
    return {
        language,
        shop,
        title: t("prime.print.monthTitle", { month: monthName }),
        facts: (["sent", "delivered", "returned", "cancelled", "open"] as const).map((key) => ({ label: t(`prime.month.${key}`), value: String(report[key]) })),
        totals: [
            { label: t("prime.month.collected"), amount: report.collected },
            { label: t("prime.month.fees"), amount: report.fees },
            ...(payments ? [{ label: t("prime.print.paidInMonth"), amount: payments.reduce((sum, p) => sum + p.amount, 0) }] : []),
        ],
        tables: [
            ...(payments && payments.length > 0
                ? [
                      {
                          heading: t("prime.print.payments"),
                          columns: [{ label: t("prime.print.payment") }, { label: t("prime.print.paidOn") }, { label: t("prime.cash.csv.paid"), money: true, sum: true }],
                          rows: payments.map((p) => [String(p.id), p.at ? day(p.at) : null, p.amount]),
                          totalLabel: t("prime.print.total"),
                      },
                  ]
                : []),
            {
                heading: t("prime.print.monthParcels"),
                columns: [
                    { label: t("prime.cash.csv.order") },
                    { label: t("prime.cash.csv.customer") },
                    { label: t("prime.month.csv.city") },
                    { label: t("prime.month.csv.sent") },
                    { label: t("prime.month.csv.outcome") },
                    { label: t("prime.cash.colCollected"), money: true },
                    { label: t("prime.cash.colFee"), money: true },
                ],
                rows: parcels.map((p) => [p.orderNumber, p.customerName, p.city, day(p.sentAt), t(`prime.month.${primeMonthOutcome(p.orderStatus)}`), p.collected, p.fee]),
            },
        ],
        foot: t("prime.print.foot", { day: day(printedAt) }),
        currency: t("common.iqd"),
    };
}
