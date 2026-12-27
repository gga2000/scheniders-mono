"use client";

import type { ReactNode } from "react";
import { Banknote, CreditCard, Wallet } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { isPrepaid } from "@/lib/order-money";
import { cn, formatIQD } from "@/lib/utils";
import type { PaymentStatus } from "@/types/order";
import { GiftToggle } from "../gift-toggle";
import { SectionTitle } from "./order-window-section";

/** «عند الاستلام · المندوب يستلم 60,000 د.ع»: how an order is paid, in the words of what the courier does. */
export function paymentLine(t: (key: string, vars?: Record<string, string | number>) => string, prepaid: boolean, collect: number): string {
    const how = t(prepaid ? "orderWindow.pay.prepaid" : "orderWindow.pay.cod");
    const what = collect > 0 ? t("orderWindow.pay.collects", { amount: formatIQD(collect) }) : t("orderWindow.pay.collectsNothing");
    return `${how} · ${what}`;
}

interface OrderWindowPaymentProps {
    status: PaymentStatus | null | undefined;
    /** What the courier collects when the order is paid on delivery. */
    codAmount: number;
    isGift: boolean;
    onStatus: (status: PaymentStatus) => void;
    onGift: (isGift: boolean) => void;
}

/**
 * How the order is paid, as the two things that can happen to the money: the
 * courier collects it, or it was paid already. Older statuses that collect on
 * delivery all the same («معلق», «جزئي») show as the first and are left as
 * stored until the other choice is pressed.
 */
export function OrderWindowPayment({ status, codAmount, isGift, onStatus, onGift }: OrderWindowPaymentProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const prepaid = isPrepaid(status);

    const choice = (selected: boolean, onPick: () => void, title: string, detail: string, icon: ReactNode) => (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={onPick}
            className={cn(
                "flex min-w-[200px] flex-1 items-center gap-2.5 rounded-[13px] border px-3 py-2.5 text-start transition-colors max-md:min-h-[60px] max-md:rounded-[18px] max-md:px-4",
                selected
                    ? "border-green-700 bg-green-50/70 shadow-[inset_0_0_0_1px_#15803D] dark:border-green-500 dark:bg-green-400/10 dark:shadow-[inset_0_0_0_1px_#22c55e]"
                    : "border-[var(--ow-line)] bg-[var(--card-bg)] hover:bg-[var(--background)]",
            )}
        >
            <span aria-hidden="true" className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px]", selected ? "border-green-700 dark:border-green-400" : "border-[var(--ow-line)]")}>
                {selected && <span className="h-2 w-2 rounded-full bg-green-700 dark:bg-green-400" />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[13px] font-bold text-foreground max-md:text-[16px]">{title}</span>
                <bdi dir={dir} className="truncate text-xs tabular-nums text-muted max-md:text-[14px]">{detail}</bdi>
            </span>
            <span aria-hidden="true" className={cn("shrink-0", selected ? "text-green-700 dark:text-green-400" : "text-muted")}>{icon}</span>
        </button>
    );

    return (
        <div data-order-window-payment="">
            <SectionTitle tone="payment" icon={<Wallet />} className="mb-1.5">{t("orderWindow.pay.title")}</SectionTitle>
            <div className="flex flex-wrap items-center gap-2.5 max-md:flex-col max-md:items-stretch">
                <div role="radiogroup" aria-label={t("orderWindow.pay.title")} className="flex min-w-0 flex-1 flex-wrap items-stretch gap-2.5">
                    {choice(
                        !prepaid,
                        () => { if (prepaid) onStatus("cod"); },
                        t("orderWindow.pay.cod"),
                        codAmount > 0 ? t("orderWindow.pay.collects", { amount: formatIQD(codAmount) }) : t("orderWindow.pay.collectsNothing"),
                        <Banknote className="h-[18px] w-[18px]" />,
                    )}
                    {choice(
                        prepaid,
                        () => { if (!prepaid) onStatus("prepaid"); },
                        t("orderWindow.pay.prepaid"),
                        t("orderWindow.pay.collectsNothing"),
                        <CreditCard className="h-[18px] w-[18px]" />,
                    )}
                </div>
                <GiftToggle value={isGift} onChange={onGift} collectsCash={!prepaid} className="shrink-0" />
            </div>
        </div>
    );
}
