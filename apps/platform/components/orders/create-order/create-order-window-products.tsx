"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLineAmount } from "@/hooks/use-line-amount";
import { useState } from "react";
import { Minus, Mic, Package, Plus, Trash2, Truck } from "lucide-react";
import { governorateLabel } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toWholeIqd } from "@/lib/order-money";
import { orderItemLabel } from "@/lib/orders/item-label";
import { discountForRule, inferDiscountRule, NO_DISCOUNT, type DiscountRule } from "@/lib/orders/discount-rule";
import { discountForTotal, linesForTotal } from "@/lib/orders/order-total";
import { cn, formatIQD, formatIQDChange } from "@/lib/utils";
import { QuickAddRow } from "../quick-add-row";
import { OrderWindowDiscount } from "../order-window/order-window-discount";
import { OrderWindowTotal } from "../order-window/order-window-total";
import { OrderWindowPayment } from "../order-window/order-window-payment";
import { SectionTitle } from "../order-window/order-window-section";
import { OW_CARD, OW_CHIP_BTN, OW_FIELD } from "../order-window/ui";
import type { CreateOrderModel } from "./use-create-order-model";
import { describedByError, FieldError } from "./field-error";
import { PrimeFeeLine } from "./prime-fee-line";
import { FillMark } from "./fill-effect";
import { LineFloor } from "../order-window/line-floor";
import { useLineFloors } from "@/hooks/use-floor-prices";
import { floorRoom } from "@/lib/orders/floor-room";
import { LineNoteButton, LineNoteField, useOpenNotes } from "../order-window/line-note";
import { LINE_TABLE_FROM, totalPieces } from "@/lib/orders/fold-lines";

const PHOTO = "h-12 w-12 shrink-0 rounded-[12px]";
const PHOTO_DENSE = "h-10 w-10 shrink-0 rounded-[10px]";

/**
 * Left column of the New order window: what is being ordered, as one card the
 * same as the order window while editing. The lines, the shop's usual few
 * products in one press, the discount, how it is paid and the total.
 */
export function CreateOrderWindowProducts({ m }: { m: CreateOrderModel }) {
    const dir = useTextDir();
    const { language } = useLanguage();
    const amount = useLineAmount();
    const {
        t, orderType, formData, errors, updateField, setShowProductPicker, handleProductSelect, updateItem, removeItem,
        editingPriceIndex, setEditingPriceIndex, discount, setDiscount, shopFee, deliveryFee, setDeliveryFee,
        includeDeliveryFee, setIncludeDeliveryFee, subtotal, actualDeliveryFee, total, prepaidHeard, confirmPrepaidHeard, setFormData, joinedAt, setItemNote, credit,
    } = m;
    const items = formData.items;
    const isTake = orderType === "take";
    // Ideas 6 and 19: a tight table from four lines, a note per line.
    const dense = items.length >= LINE_TABLE_FROM;
    const notes = useOpenNotes();
    // «آخر سعر»: how low staff may go. Handing stock out has no price to bargain over.
    const floors = useLineFloors(items, !isTake);

    // The rule the discount chips show. A discount set from elsewhere (a reader,
    // a draft, «مسح») does not match the remembered rule, so the chips then
    // show what the amount itself reads as.
    const [rule, setRule] = useState<DiscountRule | null>(null);
    const shownRule = rule && discountForRule(rule, subtotal, actualDeliveryFee) === discount
        ? rule
        : inferDiscountRule(discount, subtotal, actualDeliveryFee);
    const applyRule = (next: DiscountRule) => {
        setRule(next);
        setDiscount(discountForRule(next, subtotal, actualDeliveryFee));
    };
    /** The total typed by hand: lower is a discount, higher raises the product prices (lib/orders/order-total). */
    const setOrderTotal = (typed: number) => {
        // The customer's credit comes off on top of what is agreed here.
        const wanted = typed + credit.applied;
        const products = wanted - actualDeliveryFee;
        if (products > subtotal) {
            setFormData((f) => ({ ...f, items: linesForTotal(f.items, products) }));
            setRule(NO_DISCOUNT);
            setDiscount(0);
        } else {
            applyRule({ kind: "amount", amount: discountForTotal(wanted, subtotal, actualDeliveryFee) });
        }
    };

    // A rule that follows the order (a percent, "round the total") moves with each added line.
    const followRule = (nextSubtotal: number) => {
        if (shownRule.kind !== "amount") setDiscount(discountForRule(shownRule, nextSubtotal, actualDeliveryFee));
    };
    const lineSum = (lines: typeof items) => lines.reduce((sum, line) => sum + (Number(line.price) || 0) * (Number(line.quantity) || 0), 0);
    const setQuantity = (index: number, quantity: number) => {
        updateItem(index, "quantity", quantity);
        followRule(lineSum(items.map((line, i) => (i === index ? { ...line, quantity } : line))));
    };

    const prepaid = formData.payment_status === "prepaid";

    return (
        <section className={cn(OW_CARD, "shrink-0 overflow-hidden")} data-create-order-products="">
            <div className="flex min-h-[52px] items-center gap-2 px-[18px] py-2">
                <h3>
                    <SectionTitle tone="products" icon={<Package />} className="text-[15px] text-foreground">{t("orders.create.products")}</SectionTitle>
                </h3>
                {items.length > 0 && (
                    <span className="text-xs text-muted tabular-nums">
                        <bdi dir={dir}>{items.length} {t("orderDetail.item")}{dense && ` · ${t("manyItems.peek.pieces", { count: totalPieces(items) })}`}</bdi>
                    </span>
                )}
                <button
                    type="button"
                    onClick={() => setShowProductPicker(true)}
                    className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-green-300 bg-green-50 px-3 text-xs font-semibold text-green-800 transition-colors hover:bg-green-100 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300"
                >
                    <Plus className="h-3.5 w-3.5" />
                    {t("orderDetail.addProduct")}
                </button>
            </div>

            <div className="relative isolate border-t border-[var(--card-border)]">
                <FieldError field="items" error={errors.items} className="mx-[18px] mt-2.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-600 dark:bg-red-950/40 dark:text-red-400" />
                {items.length === 0 ? (
                    <button
                        type="button"
                        onClick={() => setShowProductPicker(true)}
                        data-error={!!errors.items}
                        {...describedByError("items", errors.items)}
                        className={cn(
                            "mx-[18px] my-2.5 flex w-[calc(100%-36px)] items-center justify-center gap-2 rounded-xl border border-dashed py-4 text-xs font-semibold transition-colors",
                            errors.items
                                ? "animate-shake border-red-300 bg-red-50/50 text-red-500"
                                : "border-[var(--ow-line)] text-muted hover:border-green-400 hover:bg-green-50/40 hover:text-green-700",
                        )}
                    >
                        <Package className="h-4 w-4" />
                        {t("orders.create.clickToAdd")}
                    </button>
                ) : (
                    <div data-fill-target className="divide-y divide-[var(--card-border)]">
                        {items.map((item, index) => (
                            <div key={index} className={cn("flex items-center px-[18px]", dense ? "gap-3 py-1.5" : "gap-3.5 py-2.5")} data-order-line="">
                                {item.image_url ? (
                                    <ThumbImg size={48} loading="lazy" decoding="async" src={item.image_url} alt="" className={cn(dense ? PHOTO_DENSE : PHOTO, "object-cover")} />
                                ) : (
                                    <div className={cn(dense ? PHOTO_DENSE : PHOTO, "flex items-center justify-center bg-[var(--background)]")}>
                                        <Package className={dense ? "h-4 w-4 text-muted" : "h-5 w-5 text-muted"} />
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <p className={cn("truncate font-bold text-foreground", dense ? "text-[13.5px]" : "text-[15px]")}>{orderItemLabel(item)}</p>
                                        {joinedAt === index && (
                                            <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800 dark:bg-green-500/15 dark:text-green-300" data-testid="line-joined">
                                                {t("manyItems.joined")}
                                            </span>
                                        )}
                                    </div>
                                    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted tabular-nums", dense ? "mt-0.5" : "mt-1")}>
                                        {/* The unit price, changed in place: a reseller's price, a gift at 0. */}
                                        {editingPriceIndex === index ? (
                                            <input
                                                type="number"
                                                min={0}
                                                value={item.price}
                                                onChange={(e) => updateItem(index, "price", toWholeIqd(e.target.value))}
                                                onBlur={() => setEditingPriceIndex(null)}
                                                onKeyDown={(e) => e.key === "Enter" && setEditingPriceIndex(null)}
                                                autoFocus
                                                aria-label={t("orders.create.win.unitPrice")}
                                                className={cn(OW_FIELD, "h-7 w-28 rounded-lg px-2 text-xs tabular-nums")}
                                            />
                                        ) : (
                                            <button type="button" onClick={() => setEditingPriceIndex(index)} title={t("orders.create.win.unitPrice")} className="shrink-0 whitespace-nowrap rounded-md px-1 -mx-1 hover:bg-[var(--background)] hover:text-foreground">
                                                {amount.price(item)}
                                            </button>
                                        )}
                                        <LineFloor line={item} floor={floors[index] ?? null} />
                                        <button
                                            type="button"
                                            onClick={() => updateItem(index, "is_open_box", !item.is_open_box)}
                                            aria-pressed={Boolean(item.is_open_box)}
                                            className={cn(OW_CHIP_BTN, "h-[22px] rounded-[7px] px-2 text-[11.5px]", item.is_open_box && "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200")}
                                        >
                                            {item.is_open_box ? t("orders.create.openBox") : t("orders.create.newItem")}
                                        </button>
                                        {!notes.isOpen(index, item.note) && <LineNoteButton onOpen={() => notes.openAt(index)} />}
                                    </div>
                                    {notes.isOpen(index, item.note) && <LineNoteField note={item.note ?? ""} onChange={(note) => setItemNote(index, note)} />}
                                </div>
                                <div className={cn("flex shrink-0 items-center rounded-xl border border-[var(--ow-line)]", dense ? "h-8" : "h-9")}>
                                    <button
                                        type="button"
                                        onClick={() => setQuantity(index, Math.max(1, item.quantity - 1))}
                                        disabled={item.quantity <= 1}
                                        className={cn("flex h-full items-center justify-center rounded-l-xl text-foreground hover:bg-[var(--background)] disabled:opacity-35", dense ? "w-8" : "w-9")}
                                        aria-label={t("orderWindow.items.less")}
                                    >
                                        <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className={cn("text-center text-sm font-bold tabular-nums text-foreground", amount.isAmount(item) ? "min-w-[4.5rem] px-1 whitespace-nowrap" : "w-7")}>{amount.stepper(item)}</span>
                                    <button
                                        type="button"
                                        onClick={() => setQuantity(index, item.quantity + 1)}
                                        className={cn("flex h-full items-center justify-center rounded-r-xl text-foreground hover:bg-[var(--background)]", dense ? "w-8" : "w-9")}
                                        aria-label={t("orderWindow.items.more")}
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                                <span className={cn("shrink-0 text-right font-bold tabular-nums text-foreground", dense ? "w-[92px] text-[13.5px]" : "w-[104px] text-[15px]")}>{formatIQD(item.price * item.quantity)}</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        removeItem(index);
                                        followRule(lineSum(items.filter((_, i) => i !== index)));
                                    }}
                                    className={cn("flex shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400", dense ? "h-8 w-8" : "h-9 w-9")}
                                    title={t("orderDetail.deleteItem")}
                                    aria-label={t("orderDetail.deleteItem")}
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
                <FillMark field="items" />
            </div>

            {/* The shop's usual few products in one press; «إضافة منتج» above opens the whole list. */}
            <QuickAddRow
                items={items}
                onAdd={(line) => {
                    handleProductSelect(line);
                    followRule(lineSum([...items, line]));
                }}
                onQuantity={setQuantity}
                onBrowse={() => setShowProductPicker(true)}
                className="border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-[18px] py-2.5"
            />

            {!isTake && items.length > 0 && (
                <>
                    <div className="border-t border-[var(--card-border)] px-[18px] py-2.5">
                        <OrderWindowDiscount subtotal={subtotal} delivery={actualDeliveryFee} discount={discount} rule={shownRule} onRule={applyRule} floorRoom={floorRoom(items, floors, discount)} />
                    </div>
                    <div className="relative isolate border-t border-[var(--card-border)] px-[18px] py-2.5">
                        <OrderWindowPayment
                            status={formData.payment_status}
                            codAmount={prepaid ? 0 : total}
                            isGift={orderType === "delivery" && (formData.is_gift ?? false)}
                            onStatus={(status) => updateField("payment_status", status)}
                            onGift={(isGift) => updateField("is_gift", isGift)}
                        />
                        <FillMark field="payment_status" />
                        {/* Voice heard "already paid": asked, never filled in by itself. */}
                        {prepaidHeard && !prepaid && (
                            <button
                                type="button"
                                data-prepaid-heard
                                onClick={confirmPrepaidHeard}
                                className="mt-2 flex items-center gap-1 rounded-lg border border-dashed border-emerald-400 bg-emerald-50/60 px-2.5 py-1 text-[11px] font-medium text-emerald-700 transition-all hover:bg-emerald-100"
                            >
                                <Mic className="h-3 w-3" />
                                {t("voice.order.prepaidConfirm")}
                            </button>
                        )}
                    </div>
                </>
            )}

            {items.length > 0 && (
                <div className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-[18px] py-2.5" data-create-order-total="">
                    <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-[15px] font-bold text-foreground">{t("orders.create.grandTotal")}</span>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted">
                            <bdi dir={dir}>
                                {[
                                    `${t("orderWindow.items.subtotal")} ${formatIQD(subtotal)}`,
                                    discount > 0 && `${t("orderWindow.items.discount")} ${formatIQDChange(-discount)}`,
                                    credit.applied > 0 && `${t("credit.title")} ${formatIQDChange(-credit.applied)}`,
                                ].filter(Boolean).join(" · ")}
                            </bdi>
                            {/* The delivery fee the customer pays on top, when the shop charges one. */}
                            {orderType === "delivery" && (
                                <span className="inline-flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        aria-pressed={includeDeliveryFee}
                                        onClick={() => setIncludeDeliveryFee(!includeDeliveryFee)}
                                        className={cn(OW_CHIP_BTN, "h-6 rounded-[7px] px-2 text-[11.5px]", includeDeliveryFee && "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-50 dark:border-sky-400/40 dark:bg-sky-400/10 dark:text-sky-200")}
                                    >
                                        <Truck className="h-3 w-3" />
                                        {t("orderDetail.deliveryFee")}
                                    </button>
                                    {includeDeliveryFee ? (
                                        <input
                                            type="number"
                                            min={0}
                                            value={deliveryFee}
                                            onChange={(e) => setDeliveryFee(toWholeIqd(e.target.value))}
                                            aria-label={t("orderDetail.deliveryFee")}
                                            className={cn(OW_FIELD, "h-6 w-20 rounded-[7px] px-2 text-right text-[11.5px] tabular-nums")}
                                        />
                                    ) : formData.city && shopFee > 0 ? (
                                        <bdi dir={dir} data-delivery-not-added="">
                                            {t("orders.create.deliveryNotAdded", { place: governorateLabel(formData.city, language), fee: formatIQD(shopFee) })}
                                        </bdi>
                                    ) : null}
                                </span>
                            )}
                        </div>
                        <PrimeFeeLine m={m} />
                    </div>
                    <OrderWindowTotal total={total} onTotal={setOrderTotal} />
                </div>
            )}
        </section>
    );
}
