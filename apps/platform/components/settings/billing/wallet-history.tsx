"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, CreditCard, Gift, Minus } from "lucide-react";
import { cn, formatIQD, formatIQDChange } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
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
    // The staff's reason after the colon stays in the staff log (admin_take_back_topup).
    if (description.startsWith("Taken back: ")) return t("billing.tx.takenBack");
    if (description.startsWith("Monthly subscription")) return t("billing.tx.monthly");
    if (description === "Order charge") return t("billing.tx.orderCharge");
    return description || t("billing.tx.other");
}

/** Rows before «show more»: the card sits under the plans, so the whole log would bury what follows. */
const FIRST_ROWS = 10;

export function WalletHistory({ transactions }: { transactions: WalletTransaction[] }) {
    const { t, language } = useLanguage();
    const [all, setAll] = useState(false);
    const shown = all ? transactions : transactions.slice(0, FIRST_ROWS);

    return (
        <div className="pastel-card p-6">
            <div className="flex items-center gap-2 mb-5">
                <div className="w-8 h-8 rounded-lg bg-(--pastel-mint) flex items-center justify-center">
                    <CreditCard className="h-4 w-4 text-teal-700" />
                </div>
                <h3 className="text-base font-semibold text-foreground">{t("billing.tx.title")}</h3>
            </div>

            {transactions.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">{t("billing.tx.empty")}</p>
            ) : (
                <div className="divide-y divide-(--card-border)">
                    {shown.map((tx) => {
                        // Free days move no money: no amount, no balance, never the charge's red arrow.
                        const gift = tx.type === "gift";
                        const credit = tx.amount_iqd > 0;
                        const free = !gift && tx.amount_iqd === 0;
                        return (
                            <div key={tx.id} className="flex items-center justify-between py-3" data-testid={gift ? "wallet-gift" : undefined}>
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
                    })}
                </div>
            )}
            {transactions.length > FIRST_ROWS && (
                <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="mt-3 w-full rounded-lg py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-(--background) hover:text-foreground">
                    <bdi>{all ? t("billing.tx.showLess") : t("billing.tx.showAll", { count: transactions.length })}</bdi>
                </button>
            )}
        </div>
    );
}
