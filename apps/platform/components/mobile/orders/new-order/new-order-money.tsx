"use client";

import { Banknote, CircleCheck, Mic, Pencil } from "lucide-react";
import { useState, type ReactNode } from "react";
import { governorateLabel } from "@scheniders/shared";
import { CreateOrderDeliveryStop } from "@/components/orders/create-order/create-order-delivery-stop";
import { FillMark } from "@/components/orders/create-order/fill-effect";
import { PrimeFeeLine } from "@/components/orders/create-order/prime-fee-line";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import type { CreateOrderMoney } from "@/components/orders/create-order/use-create-order-money";
import { FloorRoomLine } from "@/components/orders/order-window/floor-room-line";
import { OrderSection } from "@/components/mobile/orders/open-order/parts";
import { BigSwitch } from "@/components/mobile/shell/big-switch";
import { PhoneNote } from "@/components/mobile/shell/phone-note";
import { PhoneNumberSheet } from "@/components/mobile/shell/phone-number-sheet";
import { PhonePills, type PhonePill } from "@/components/mobile/shell/phone-pills";
import { arabicTo } from "@/lib/arabic-to";
import { isPrepaid } from "@/lib/order-money";
import { DISCOUNT_QUICK_AMOUNTS, discountForRule, discountShare, NO_DISCOUNT, roundOffDiscount } from "@/lib/orders/discount-rule";
import { cn, formatCount, formatIQD, formatIQDChange } from "@/lib/utils";

/**
 * What the customer pays, as a receipt whose lines are the controls: the
 * products, what comes off, the delivery on top, and who takes the money.
 * The total itself waits in the dock. Nothing to show before the first product.
 */
export function NewOrderMoney({ m, money }: { m: CreateOrderModel; money: CreateOrderMoney }) {
    const { t, orderType, formData, subtotal, discount, credit } = m;
    if (formData.items.length === 0) return null;
    return (
        <OrderSection title={t("phone.newOrder.money")} className="px-3 [&>header]:px-2" data-testid="phone-order-money">
            <MoneyLine label={t("orderWindow.items.subtotal")} amount={formatIQD(subtotal)} />
            <Discount m={m} money={money} />
            {credit.applied > 0 && <MoneyLine label={t("credit.title")} amount={formatIQDChange(-credit.applied)} minus={discount > 0 || credit.applied > 0} />}
            {orderType === "delivery" && <DeliveryFee m={m} />}
            <Payment m={m} />
        </OrderSection>
    );
}

function MoneyLine({ label, amount, minus = false }: { label: string; amount: string; minus?: boolean }) {
    return (
        <p className="flex min-h-11 items-center justify-between gap-3 px-2">
            <span className="text-[16px] font-medium text-[var(--foreground-muted)]">{label}</span>
            <bdi className={cn("text-[17px] font-bold tabular-nums", minus ? "text-red-700 dark:text-red-300" : "text-foreground")}>{amount}</bdi>
        </p>
    );
}

const MODES = ["amount", "percent"] as const;

/** What comes off: one tap for the usual amounts, typed for any other, as dinars or a percent. */
function Discount({ m, money: { rule, applyRule, floorRoom } }: { m: CreateOrderModel; money: CreateOrderMoney }) {
    const { t, subtotal, actualDeliveryFee, discount } = m;
    const [typing, setTyping] = useState(false);
    const [mode, setMode] = useState<(typeof MODES)[number]>("amount");
    const total = subtotal + actualDeliveryFee;
    const roundOff = roundOffDiscount(subtotal, actualDeliveryFee);
    const amount = rule.kind === "amount" ? rule.amount : null;
    // A percent, or an amount none of the buttons shows.
    const other = rule.kind === "percent" || (amount !== null && amount > 0 && !DISCOUNT_QUICK_AMOUNTS.some((quick) => quick === amount));

    const pills: PhonePill[] = [
        { id: "none", label: t("orderWindow.discount.none"), count: null, on: amount === 0, pick: () => applyRule(NO_DISCOUNT) },
        ...DISCOUNT_QUICK_AMOUNTS.filter((quick) => quick <= subtotal).map((quick) => ({ id: String(quick), label: formatCount(quick), count: null, on: amount === quick, pick: () => applyRule({ kind: "amount", amount: quick }) })),
        // Offered only when there is something above the round thousand to take off.
        ...(rule.kind === "round" || roundOff > 0 ? [{ id: "round", label: t("orderWindow.discount.roundTo", { total: formatCount(total - roundOff) }), count: null, on: rule.kind === "round", pick: () => applyRule({ kind: "round" }) }] : []),
        {
            id: "other",
            label: other ? (rule.kind === "percent" ? `${rule.percent}%` : formatCount(discount)) : t("orderWindow.discount.other"),
            icon: <Pencil className="h-4 w-4" />,
            count: null,
            on: other,
            pick: () => {
                setMode(rule.kind === "percent" ? "percent" : "amount");
                setTyping(true);
            },
        },
    ];

    return (
        <div data-testid="phone-order-discount">
            <MoneyLine label={t("orderWindow.items.discount")} amount={discount > 0 ? formatIQDChange(-discount) : formatIQD(0)} minus={discount > 0} />
            <PhonePills on="sheet" pills={pills} className="-mx-3 px-4 pt-0.5" />
            {discount > 0 && (
                <p className="px-2 pb-1 text-[14px] leading-snug text-[var(--foreground-muted)]">
                    {rule.kind === "percent"
                        // The typed percent, not the share of the rounded amount: 10% must not read back as 10.4%.
                        ? t("orderWindow.discount.percentRounded", { percent: rule.percent })
                        : t("orderWindow.discount.share", { percent: discountShare(discount, subtotal) })}
                    {rule.kind !== "amount" && ` · ${t("orderWindow.discount.follows")}`}
                </p>
            )}
            <div className="px-2 pb-1 empty:hidden"><FloorRoomLine room={floorRoom} /></div>

            <PhoneNumberSheet
                open={typing}
                onClose={() => setTyping(false)}
                title={t("orderWindow.items.discount")}
                kind={mode}
                value={mode === "percent" ? (rule.kind === "percent" ? rule.percent : 0) : discount}
                unit={mode === "percent" ? "%" : undefined}
                max={mode === "percent" ? 100 : subtotal}
                thousands={mode === "amount"}
                hint={(typed) => {
                    const off = mode === "percent" ? discountForRule({ kind: "percent", percent: typed }, subtotal, actualDeliveryFee) : typed;
                    return t("phone.newOrder.pays", { amount: formatIQD(Math.max(0, total - off)) });
                }}
                onDone={(typed) => applyRule(mode === "percent" ? { kind: "percent", percent: typed } : { kind: "amount", amount: typed })}
            >
                <div role="group" aria-label={t("orderWindow.items.discount")} className="grid grid-cols-2 gap-1.5 rounded-[20px] bg-foreground/[0.05] p-1.5">
                    {MODES.map((option) => (
                        <button key={option} type="button" aria-pressed={mode === option} onClick={() => setMode(option)} className={cn("min-h-11 rounded-[15px] text-[16px] font-bold", mode === option ? "bg-foreground text-background" : "text-foreground active:bg-foreground/[0.06]")}>
                            {t(`orderWindow.discount.mode.${option}`)}
                        </button>
                    ))}
                </div>
            </PhoneNumberSheet>
        </div>
    );
}

/** The fee the customer pays on top of the products, when the shop charges one. */
function DeliveryFee({ m }: { m: CreateOrderModel }) {
    const { t, language, formData, shopFee, deliveryFee, setDeliveryFee, includeDeliveryFee, setIncludeDeliveryFee, shopAddsDelivery } = m;
    const [typing, setTyping] = useState(false);
    const label = t("orderDetail.deliveryFee");
    const place = formData.city ? governorateLabel(formData.city, language) : "";
    return (
        <div data-testid="phone-order-delivery-fee">
            <div className="flex min-h-14 items-center gap-1 ps-2">
                <span className="min-w-0 flex-1 text-[16px] font-medium leading-snug text-[var(--foreground-muted)]">
                    {includeDeliveryFee && place ? t("orders.create.deliveryTo", { place: language === "ar" ? arabicTo(place) : place }) : label}
                </span>
                {includeDeliveryFee && (
                    <button type="button" onClick={() => setTyping(true)} aria-label={`${label}: ${formatIQD(deliveryFee)}`} className="flex min-h-11 items-center gap-2 rounded-full bg-foreground/[0.06] px-4 text-[17px] font-bold tabular-nums text-foreground active:bg-foreground/[0.12]">
                        <bdi>{formatIQD(deliveryFee)}</bdi>
                        <Pencil className="h-3.5 w-3.5 text-[var(--foreground-muted)]" aria-hidden="true" />
                    </button>
                )}
                <BigSwitch label={label} on={includeDeliveryFee} onFlip={setIncludeDeliveryFee} />
            </div>
            {!includeDeliveryFee && place && shopFee > 0 && shopAddsDelivery && (
                <p className="px-2 pb-2 text-[14px] leading-snug text-[var(--foreground-muted)]">
                    {t("orders.create.deliveryNotAdded", { place, fee: formatIQD(shopFee) })}
                </p>
            )}
            <CreateOrderDeliveryStop m={m} className="flex min-h-11 w-full items-center px-2 text-start text-[15px] leading-snug" />
            <PrimeFeeLine m={m} />
            <PhoneNumberSheet open={typing} onClose={() => setTyping(false)} title={label} value={deliveryFee} thousands onDone={setDeliveryFee} />
        </div>
    );
}

/** When the customer pays: on getting it, or before. */
function Payment({ m }: { m: CreateOrderModel }) {
    const { t, orderType, formData, updateField, prepaidHeard, confirmPrepaidHeard } = m;
    const prepaid = isPrepaid(formData.payment_status);

    const half = (on: boolean, pick: () => void, icon: ReactNode, title: string, detail: string) => (
        <button type="button" role="radio" aria-checked={on} aria-pressed={on} onClick={pick} className={cn("flex min-h-[72px] min-w-0 flex-col justify-center rounded-[20px] px-3.5 py-2 text-start [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:shrink-0", on ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground active:bg-foreground/[0.1]")}>
            <span className="flex items-center gap-2 text-[16px] font-bold leading-tight">{icon}{title}</span>
            <span className={cn("mt-0.5 text-[14px] font-medium leading-snug tabular-nums", on ? "opacity-80" : "text-[var(--foreground-muted)]")}>{detail}</span>
        </button>
    );

    return (
        <div className="pt-2">
            <div role="radiogroup" aria-label={t("orderWindow.pay.title")} className="relative isolate grid grid-cols-2 gap-1.5">
                {half(!prepaid, () => { if (prepaid) updateField("payment_status", "cod"); }, <Banknote aria-hidden="true" />, t("orderWindow.pay.cod"), t(orderType === "shop" ? "phone.newOrder.paysAtShop" : "phone.newOrder.collects"))}
                {half(prepaid, () => updateField("payment_status", "prepaid"), <CircleCheck aria-hidden="true" />, t("orderWindow.pay.prepaid"), t(orderType === "shop" ? "phone.newOrder.paidAlready" : "orderWindow.pay.collectsNothing"))}
                <FillMark field="payment_status" />
            </div>
            {/* Voice heard "already paid": asked, never filled in by itself. */}
            {prepaidHeard && !prepaid && (
                <button type="button" data-prepaid-heard onClick={confirmPrepaidHeard} className="mt-2 block w-full text-start active:opacity-80">
                    <PhoneNote icon={Mic} tone="info" title={t("voice.order.prepaidConfirm")} />
                </button>
            )}
        </div>
    );
}
