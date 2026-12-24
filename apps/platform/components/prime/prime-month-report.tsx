"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStoreName } from "@/hooks/use-store-name";
import { usePrimeMonthReport } from "@/hooks/use-prime-month-report";
import { downloadCsv } from "@/lib/export-utils";
import { baghdadDayKey } from "@/lib/order-window";
import { formatBaghdadDate } from "@/lib/customer-format";
import { primeMonthKey, primeMonthOutcome, primeMonthPayments, primeRecentMonths } from "@/lib/prime/month-report";
import { primeMonthPrintPage } from "@/lib/prime/payment-print";
import { primePrintDocument } from "@/lib/prime/statement-print";
import { printHtmlDocument } from "@/lib/print-html";

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const MONTHS_SHOWN = 6;

/**
 * «تقرير الشهر»: one month of Prime parcels in numbers (sent, delivered,
 * returned, cancelled, still moving, and the cash and fees on the delivered
 * ones) with a CSV of every parcel and a printed page for the accountant. It reads the parcels
 * handed to Prime in the Baghdad month and files each by what became of it (primeMonthOutcome).
 * It changes no profit rule.
 */
export function PrimeMonthReport({ payments }: { payments: readonly { id: number; at: string | null; amount: number }[] }) {
    const { t, language } = useLanguage();
    const { tenantId } = useAuth();
    const shop = useStoreName(tenantId);
    const dir = useTextDir();
    // The months on offer are fixed when the tab opens, so the list does not shift while one is read.
    const [months] = useState(() => primeRecentMonths(Date.now(), MONTHS_SHOWN));
    const [month, setMonth] = useState(() => primeMonthKey(Date.now()));
    const { parcels, report, isPending, isError } = usePrimeMonthReport(month, true);
    const monthName = (key: string) => {
        const [year, number] = key.split("-").map(Number);
        return new Date(Date.UTC(year, number - 1, 15)).toLocaleDateString(language === "ar" ? "ar-IQ-u-nu-latn" : "en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    };

    const exportCsv = () =>
        downloadCsv(
            [
                t("prime.cash.csv.order"),
                t("prime.cash.csv.customer"),
                t("prime.month.csv.city"),
                t("prime.month.csv.sent"),
                t("prime.month.csv.outcome"),
                t("prime.month.csv.prime"),
                t("prime.cash.colCollected"),
                t("prime.cash.colFee"),
            ],
            parcels.map((p) => [
                p.orderNumber,
                p.customerName,
                p.city ?? "",
                baghdadDayKey(Date.parse(p.sentAt)),
                t(`prime.month.${primeMonthOutcome(p)}`),
                p.primeStatus ?? "",
                p.collected ?? "",
                p.fee ?? "",
            ]),
            `prime-${month}`,
        );

    const print = () => {
        if (!report) return;
        const page = primeMonthPrintPage(
            { monthName: monthName(month), report, parcels, payments: primeMonthPayments(payments, month), shop: shop.data ?? "", printedAt: new Date().toISOString() },
            { t, language, day: (iso) => formatBaghdadDate(iso, language) },
        );
        printHtmlDocument(primePrintDocument(page));
    };

    const lines: { key: string; label: string; value: string }[] = report
        ? [
              { key: "sent", label: t("prime.month.sent"), value: String(report.sent) },
              { key: "delivered", label: t("prime.month.delivered"), value: String(report.delivered) },
              { key: "returned", label: t("prime.month.returned"), value: String(report.returned) },
              { key: "cancelled", label: t("prime.month.cancelled"), value: String(report.cancelled) },
              { key: "open", label: t("prime.month.open"), value: String(report.open) },
              { key: "collected", label: t("prime.month.collected"), value: amount.format(report.collected) },
              { key: "fees", label: t("prime.month.fees"), value: amount.format(report.fees) },
          ]
        : [];

    return (
        <section data-prime-month className="flex flex-col gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
            <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-foreground">{t("prime.month.title")}</h3>
                <div className="flex gap-1.5">
                    <button
                        type="button"
                        data-prime-month-print
                        onClick={print}
                        disabled={parcels.length === 0}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 text-xs font-semibold text-foreground hover:bg-black/[0.03] disabled:opacity-50 dark:hover:bg-white/5"
                    >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("prime.sheet.printShort")}
                    </button>
                    <button
                        type="button"
                        onClick={exportCsv}
                        disabled={parcels.length === 0}
                        className="inline-flex h-8 items-center rounded-full border border-[var(--card-border)] px-3 text-xs font-semibold text-foreground hover:bg-black/[0.03] disabled:opacity-50 dark:hover:bg-white/5"
                    >
                        CSV
                    </button>
                </div>
            </div>
            <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                aria-label={t("prime.month.title")}
                className="h-9 rounded-xl border border-[var(--card-border)] bg-transparent px-2.5 text-sm text-foreground"
            >
                {months.map((key) => (
                    <option key={key} value={key}>
                        {monthName(key)}
                    </option>
                ))}
            </select>
            {isPending ? (
                <div className="h-32 animate-pulse rounded-xl bg-black/[0.03] dark:bg-white/5" aria-busy="true" />
            ) : isError ? (
                <p dir={dir} className="text-left text-sm text-muted">
                    {t("orders.prime.unreachable")}
                </p>
            ) : (
                <dl className="flex flex-col">
                    {lines.map((line) => (
                        <div key={line.key} data-month-line={line.key} className="flex items-baseline justify-between gap-3 border-t border-[#F0EDE7] py-1.5 first:border-t-0 dark:border-white/10">
                            <dt dir={dir} className="text-left text-[13px] text-muted">
                                {line.label}
                            </dt>
                            <dd className="text-sm font-bold text-foreground tabular-nums">{line.value}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </section>
    );
}
