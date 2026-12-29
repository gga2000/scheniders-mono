"use client";

import { useMemo, useRef, useState } from "react";
import { useInView } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Gift, Minus, RotateCw } from "lucide-react";
import { cn, formatIQD, formatIQDChange } from "@/lib/utils";
import { SummaryCard } from "@/components/finances/summary/summary-card";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useWalletMonth } from "@/hooks/use-wallet-month";
import { recentMonths } from "@/lib/billing/monthly-invoice";
import { monthNumber, summarizeWalletMonth } from "@/lib/billing/wallet-months";
import type { WalletTransaction } from "@/hooks/use-billing";
import { planName } from "@scheniders/shared/plans";
import { arabicDay } from "@scheniders/shared/trial-report";
import { baghdadDayKey } from "@/lib/order-window";
import { formatBillingDate } from "./billing-format";

type Translate = ReturnType<typeof useLanguage>["t"];
type Locale = ReturnType<typeof useLanguage>["language"];

/** A gift's end as its Baghdad day: «9 كانون الأول», "9 Dec", the day the console's preview names. */
function giftEnd(iso: string, locale: Locale): string {
    const day = baghdadDayKey(new Date(iso));
    if (locale === "ar") return arabicDay(day);
    return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * Free days from Fermi staff (a gift row, money desk g4): the days, what they
 * were worth and when they end. The staff reason stays in the staff log and
 * never reaches the shop.
 */
function giftLabel(tx: Pick<WalletTransaction, "gift_days" | "gift_worth_iqd" | "gift_until">, t: Translate, locale: Locale): string {
    if (!tx.gift_days || !tx.gift_until) return t("billing.tx.giftPlain");
    const days = t("billing.tx.giftDays", { count: tx.gift_days });
    const until = giftEnd(tx.gift_until, locale);
    return tx.gift_worth_iqd
        ? t("billing.tx.gift", { days, worth: formatIQD(tx.gift_worth_iqd), until })
        : t("billing.tx.giftNoWorth", { days, until });
}

/** A wallet movement in the shop's words. The database stores English notes. */
export function transactionLabel(
    tx: Pick<WalletTransaction, "type" | "description" | "payment_method" | "gift_days" | "gift_worth_iqd" | "gift_until">,
    t: Translate,
    locale: Locale,
): string {
    if (tx.type === "gift") return giftLabel(tx, t, locale);
    if (tx.type === "topup") {
        return tx.payment_method
            ? `${t("billing.tx.topup")} · ${t(`billing.method.${tx.payment_method}`, tx.payment_method)}`
            : t("billing.tx.topup");
    }
    const description = tx.description ?? "";
    const delivered = /^Delivered order (\S+)$/.exec(description);
    if (delivered) return t("billing.tx.delivered", { id: delivered[1] });
    const undone = /^Delivered order (\S+) undone$/.exec(description);
    if (undone) return t("billing.tx.deliveredUndone", { id: undone[1] });
    const upgrade = /^Plan upgrade to (\S+) plan/.exec(description);
    if (upgrade) return t("billing.tx.planUpgrade", { plan: planName(upgrade[1], locale) });
    const addon = /^Add-on (extra_member|pos_branch) x(\d+)/.exec(description);
    if (addon) return t("billing.tx.addon", { name: t(`addons.${addon[1]}`), count: addon[2] });
    const waTyped = /^WhatsApp (confirmation|offer) (\S*)$/.exec(description);
    if (waTyped) return t(waTyped[1] === "offer" ? "billing.tx.whatsappOffer" : "billing.tx.whatsappConfirm", { id: waTyped[2] });
    const custom = /^Custom WhatsApp message (confirmation|reminder|discount)( refunded)?$/.exec(description);
    if (custom) {
        return t(custom[2] ? "billing.tx.customWhatsappRefund" : "billing.tx.customWhatsapp", { message: t(`customWa.purpose.${custom[1]}`) });
    }
    const whatsapp = /^WhatsApp message (\S*)$/.exec(description);
    if (whatsapp) return whatsapp[1] ? t("billing.tx.whatsappOrder", { id: whatsapp[1] }) : t("billing.tx.whatsapp");
    if (description === "AI product photo") return t("billing.tx.photoEdit");
    if (description === "AI photo pack") return t("billing.tx.photoPack");
    // The staff's reason after the colon stays in the staff log (admin_take_back_topup).
    if (description.startsWith("Taken back: ")) return t("billing.tx.takenBack");
    if (description.startsWith("Monthly subscription")) return t("billing.tx.monthly");
    if (description === "Order charge") return t("billing.tx.orderCharge");
    return description || t("billing.tx.other");
}

/** Rows of an opened month, and how many «show more» adds: a busy shop has thousands a month. */
const FIRST_ROWS = 10;
const ROWS_STEP = 100;
/** Months on the card before «older months»: each one is a read of its own. */
const FIRST_MONTHS = 3;
const MONTHS_STEP = 3;
const MONTHS_KEPT = 60;

/** The wallet month by month: one line each, every movement inside. The last card of a long page, so it reads once it is near the screen. */
export function WalletHistory({ tenantId, createdAt }: {
    tenantId: string;
    /** When the shop was made: no lines for months before it. */
    createdAt: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [count, setCount] = useState(FIRST_MONTHS);
    const listRef = useRef<HTMLDivElement>(null);
    const near = useInView(listRef, { once: true, margin: "300px" });
    const months = recentMonths(new Date(), MONTHS_KEPT, new Date(createdAt));

    return (
        <SummaryCard title={t("billing.tx.title")} textDir={dir} testId="wallet-history">
            <div ref={listRef} className="divide-y divide-(--card-border)">
                {months.slice(0, count).map((month, i) => (
                    <WalletMonthRow key={month} tenantId={tenantId} month={month} current={i === 0} near={near} />
                ))}
            </div>
            {months.length > count && (
                <button type="button" onClick={() => setCount((n) => n + MONTHS_STEP)} className="mt-3 w-full rounded-lg py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-(--background) hover:text-foreground">
                    <bdi>{t("billing.tx.olderMonths")}</bdi>
                </button>
            )}
        </SummaryCard>
    );
}

function WalletMonthRow({ tenantId, month, current, near }: { tenantId: string; month: string; current: boolean; near: boolean }) {
    const { t } = useLanguage();
    const [open, setOpen] = useState(false);
    const [limit, setLimit] = useState(FIRST_ROWS);
    const { data, isError, refetch } = useWalletMonth(tenantId, month, current, near);
    const failed = isError && !data;
    const summary = useMemo(() => (data ? summarizeWalletMonth(month, data.transactions, data.openingBalance) : null), [data, month]);
    const rows = useMemo(() => [...(data?.transactions ?? [])].reverse(), [data]);
    const left = rows.length - limit;

    return (
        <div data-testid={`wallet-month-${month}`}>
            <button
                type="button"
                aria-expanded={open}
                disabled={!failed && rows.length === 0}
                onClick={() => (failed ? void refetch() : setOpen((v) => !v))}
                className="grid w-full grid-cols-[1.25rem_6.5rem_repeat(4,minmax(0,1fr))] items-center gap-3 py-4 text-left max-md:grid-cols-[1.25rem_1fr_1fr]"
            >
                {failed
                    ? <RotateCw className="size-4 text-muted-foreground" aria-hidden="true" />
                    : <ChevronRight className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-90", rows.length === 0 && "invisible")} aria-hidden="true" />}
                <span className="text-[17px] font-semibold tabular-nums text-foreground max-md:col-span-2">{monthNumber(month)}</span>
                {summary ? (
                    <>
                        <MonthFigure label={t("billing.tx.month.in")} value={formatIQD(summary.moneyIn)} className={summary.moneyIn > 0 ? "text-green-600" : undefined} />
                        <MonthFigure label={t("billing.tx.month.fees")} value={formatIQD(summary.fees)} />
                        <MonthFigure label={t("billing.tx.month.orders")} value={summary.orders.toLocaleString("en-US")} />
                        <MonthFigure label={t(current ? "billing.tx.month.leftNow" : "billing.tx.month.left")} value={formatIQD(summary.left)} />
                    </>
                ) : (
                    <span className="col-span-4 text-sm text-muted-foreground max-md:col-span-2 max-md:col-start-2">
                        <bdi>{t(failed ? "billing.tx.month.error" : "common.loading")}</bdi>
                    </span>
                )}
            </button>
            {open && (
                <div className="mb-3 divide-y divide-(--card-border) border-t border-(--card-border) ps-8">
                    {rows.slice(0, limit).map((tx) => <TransactionRow key={tx.id} tx={tx} />)}
                    {rows.length > FIRST_ROWS && (
                        <button type="button" onClick={() => setLimit(left > 0 ? limit + ROWS_STEP : FIRST_ROWS)} className="w-full py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                            <bdi>{left > 0 ? t("billing.tx.showMore", { count: left }) : t("billing.tx.showLess")}</bdi>
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

function MonthFigure({ label, value, className }: { label: string; value: string; className?: string }) {
    return (
        <span className="min-w-0 max-md:even:col-start-3 max-md:odd:col-start-2">
            <span className="block text-xs text-muted-foreground"><bdi>{label}</bdi></span>
            <span className={cn("block truncate text-[15px] font-semibold tabular-nums text-foreground", className)}>{value}</span>
        </span>
    );
}

function TransactionRow({ tx }: { tx: WalletTransaction }) {
    const { t, language } = useLanguage();
    // Free days move no money: no amount, no balance, never the charge's red arrow.
    const gift = tx.type === "gift";
    const credit = tx.amount_iqd > 0;
    const free = !gift && tx.amount_iqd === 0;
    return (
        <div className="flex items-center justify-between py-3" data-testid={gift ? "wallet-gift" : undefined}>
            <div className="flex min-w-0 items-center gap-3">
                <div className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    free ? "bg-(--background)" : gift || credit ? "bg-green-100 dark:bg-green-950/40" : "bg-red-100 dark:bg-red-950/40",
                )}>
                    {gift
                        ? <Gift className="h-4 w-4 text-green-600" />
                        : free
                            ? <Minus className="h-4 w-4 text-muted-foreground" />
                            : credit
                            ? <ArrowUpRight className="h-4 w-4 text-green-600" />
                            : <ArrowDownRight className="h-4 w-4 text-red-500" />}
                </div>
                <div className="min-w-0">
                    <p className={cn("text-sm font-medium text-foreground", !gift && "truncate")}>
                        <bdi>{transactionLabel(tx, t, language)}</bdi>
                    </p>
                    <p className="text-xs text-muted-foreground"><bdi>{formatBillingDate(tx.created_at, language)}</bdi></p>
                </div>
            </div>
            {!gift && <div className="ms-3 shrink-0 text-end">
                <p className={cn("text-sm font-semibold tabular-nums", free ? "text-muted-foreground" : credit ? "text-green-600" : "text-red-500")}>
                    {credit ? formatIQDChange(tx.amount_iqd) : formatIQD(tx.amount_iqd)}
                </p>
                <p className="text-xs tabular-nums text-muted-foreground">
                    <bdi>{t("billing.tx.balanceAfter", { amount: formatIQD(tx.balance_after_iqd) })}</bdi>
                </p>
            </div>}
        </div>
    );
}
