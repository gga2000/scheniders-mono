"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { balooDigits } from "@/app/fonts/baloo";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import type { CreateOrderMoney } from "@/components/orders/create-order/use-create-order-money";
import { LineFloor } from "@/components/orders/order-window/line-floor";
import { LINE_NOTE_MAX } from "@/components/orders/order-window/line-note";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { PHONE_INPUT, PhoneField, PhoneFields } from "@/components/mobile/shell/phone-field";
import { BIG_DIGITS } from "@/components/mobile/shell/phone-look";
import { PhoneNumberSheet } from "@/components/mobile/shell/phone-number-sheet";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { PhoneStepper } from "@/components/mobile/shell/phone-stepper";
import { useLineAmount } from "@/hooks/use-line-amount";
import { orderItemLabel } from "@/lib/orders/item-label";
import { cn, formatIQD } from "@/lib/utils";

const ROW = "flex min-h-[64px] items-center justify-between gap-3 px-4 py-2";
const NAME = "text-[16px] font-bold text-foreground";
/** The most of one product an order can ask for by typing. */
const QUANTITY_DIGITS = 4;

interface NewOrderLineSheetProps {
    m: CreateOrderModel;
    money: CreateOrderMoney;
    /** Which line; null while it is closed. */
    index: number | null;
    priced: boolean;
    onClose: () => void;
}

/** Everything about one line of a new order. Each change counts at once: there is nothing to save. */
export function NewOrderLineSheet({ m, money, index, priced, onClose }: NewOrderLineSheetProps) {
    const line = index === null ? undefined : m.formData.items[index];
    return (
        <PhoneSheet open={line !== undefined} onClose={onClose} title={line ? orderItemLabel(line) : ""} className={balooDigits.variable} data-testid="phone-line-sheet">
            {index !== null && line && <Line m={m} money={money} index={index} priced={priced} onClose={onClose} />}
        </PhoneSheet>
    );
}

function Line({ m, money, index, priced, onClose }: NewOrderLineSheetProps & { index: number }) {
    const { t, formData, updateItem, setItemNote } = m;
    const amount = useLineAmount();
    const [typing, setTyping] = useState<"price" | "quantity" | null>(null);
    const line = formData.items[index];
    const byAmount = amount.isAmount(line);
    const setQuantity = (quantity: number) => (quantity > 0 ? money.setQuantity(index, quantity) : remove());
    const remove = () => {
        onClose();
        money.removeLine(index);
    };

    return (
        <div className="space-y-3">
            <PhoneFields>
                {priced && (
                    <button type="button" onClick={() => setTyping("price")} className={cn(ROW, "w-full rounded-t-[24px] text-start active:bg-foreground/[0.05]")} data-testid="phone-line-price">
                        <span>
                            <span className={cn(NAME, "block")}>{t("phone.newOrder.price")}</span>
                            <span className="text-[14px]"><LineFloor line={line} floor={money.floors[index] ?? null} /></span>
                        </span>
                        <span className="flex items-center gap-2">
                            <bdi className={cn(BIG_DIGITS, "text-[22px] font-bold text-foreground")}>{amount.price(line)}</bdi>
                            <Pencil className="h-4 w-4 text-[var(--foreground-muted)]" aria-hidden="true" />
                        </span>
                    </button>
                )}
                <div className={ROW}>
                    <span className={NAME}>{t("phone.newOrder.quantity")}</span>
                    <div className="relative">
                        <PhoneStepper
                            className="[&_button]:h-12 [&_button]:w-12 [&>span]:min-w-11 [&>span]:text-[21px]"
                            value={amount.stepper(line)}
                            last={line.quantity <= 1}
                            onLess={() => setQuantity(line.quantity - 1)}
                            onMore={() => setQuantity(line.quantity + 1)}
                            labels={{ less: t("orderWindow.items.less"), more: t("orderWindow.items.more"), remove: t("orderDetail.deleteItem") }}
                        />
                        {/* A big number is typed, not pressed forty times. */}
                        {!byAmount && <button type="button" onClick={() => setTyping("quantity")} aria-label={t("phone.newOrder.quantity")} className="absolute inset-x-12 inset-y-0" data-testid="phone-line-quantity" />}
                    </div>
                </div>
                <div className="p-1.5">
                    <div role="group" className="grid grid-cols-2 gap-1.5">
                        {[false, true].map((openBox) => {
                            const on = Boolean(line.is_open_box) === openBox;
                            return (
                                <button key={String(openBox)} type="button" aria-pressed={on} onClick={() => updateItem(index, "is_open_box", openBox)} className={cn("min-h-[50px] rounded-[19px] text-[16px] font-bold", on ? "bg-foreground text-background" : "text-foreground active:bg-foreground/[0.06]")}>
                                    {t(openBox ? "orders.create.openBox" : "orders.create.newItem")}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <PhoneField htmlFor="phone-line-note" label={t("manyItems.note.add")}>
                    <input id="phone-line-note" type="text" value={line.note ?? ""} maxLength={LINE_NOTE_MAX} onChange={(event) => setItemNote(index, event.target.value)} placeholder={t("manyItems.note.placeholder")} enterKeyHint="done" className={cn(PHONE_INPUT, "pe-12")} />
                    <VoiceMicButton value={line.note ?? ""} onValueChange={(note) => setItemNote(index, note)} maxLength={LINE_NOTE_MAX} className="-top-3 end-0" />
                </PhoneField>
            </PhoneFields>
            <button type="button" onClick={remove} className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[20px] text-[17px] font-bold text-red-700 active:bg-red-500/10 dark:text-red-300" data-testid="phone-line-remove">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
                {t("orderDetail.deleteItem")}
            </button>

            <PhoneNumberSheet
                open={typing === "price"}
                onClose={() => setTyping(null)}
                title={t("phone.newOrder.price")}
                value={line.price}
                thousands
                hint={(price) => (byAmount ? <bdi>{amount.price({ ...line, price })}</bdi> : line.quantity > 1 && <bdi>{line.quantity} × {formatIQD(price)} = {formatIQD(price * line.quantity)}</bdi>)}
                onDone={(price) => money.setPrice(index, price)}
            />
            <PhoneNumberSheet open={typing === "quantity"} onClose={() => setTyping(null)} title={t("phone.newOrder.quantity")} value={line.quantity} unit="" digits={QUANTITY_DIGITS} onDone={(quantity) => setQuantity(Math.max(1, quantity))} />
        </div>
    );
}
