"use client";

import { Minus, Package, Plus, Trash2 } from "lucide-react";
import type { OrderItem } from "@/types/order";
import { cn, formatIQD } from "@/lib/utils";
import { useTextDir } from "@/hooks/use-language";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderItemLabel } from "@/lib/orders/item-label";
import { computeRefundPayout, orderReceipt, refundFeeOverItems } from "@/lib/order-money";
import { DiscountBadge } from "../discount-badge";
import { DiscountPresetSelector } from "../discount-preset-selector";
import { GiftToggle } from "../gift-toggle";
import { GiftChip } from "../card/gift-chip";
import { OrderAdProfit } from "../order-ad-profit";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OW_CHIP_BTN, OW_FIELD } from "./ui";

const PAYMENT_STATUSES = ["cod", "prepaid", "pending", "partial"] as const;

const itemsSubtotal = (items: OrderItem[]) => items.reduce((sum, item) => sum + item.price * item.quantity, 0);

/**
 * The products card of the order window: the lines, the receipt (discount,
 * fees, total, how it is paid) and, where the store tracks ads, the profit.
 * Editing swaps the same rows for controls; nothing moves.
 */
export function OrderWindowProducts({ m }: { m: OrderDetailsView }) {
    const dir = useTextDir();
    const { order, isEditing, formData, updateFormData, handleAddItem, handleUpdateItemQuantity, handleRemoveItem, t } = m;

    /** The item list being edited, or the saved one when not editing. */
    const currentItems = (): OrderItem[] => formData.items ?? order.items ?? [];
    // While editing, the raw stored lines: every action addresses a line by its
    // index there. Read-only, lines stored once per unit show as one line × N.
    const items = isEditing ? currentItems() : mergeOrderItems(order.items);

    // `price` is the items after discount WITHOUT delivery (lib/order-money).
    const receipt = orderReceipt(order);
    /** The pickup fee a refund keeps, shown as its own line; 0 on other orders. */
    const refundFeeKept = order.is_return ? Math.max(0, Math.round(Number(order.delivery_fee) || 0)) : 0;
    const refundFeeOver = order.is_return ? refundFeeOverItems(order) : 0;

    const editedDiscount = Number(formData.discount_amount ?? order.discount_amount) || 0;
    const editedPrice = Number(formData.price ?? order.price) || 0;
    const paymentStatus = (isEditing ? formData.payment_status : undefined) || order.payment_status;

    // Discount and price are two views of one number: changing either sets the other.
    const setDiscount = (discount: number) => {
        updateFormData("discount_amount", discount);
        updateFormData("price", Math.max(0, itemsSubtotal(currentItems()) - discount));
    };
    const setPrice = (price: number) => {
        updateFormData("price", price);
        updateFormData("discount_amount", Math.max(0, itemsSubtotal(currentItems()) - price));
    };
    const toggleOpenBox = (index: number) => {
        const next = [...currentItems()];
        next[index] = { ...next[index], is_open_box: !next[index].is_open_box };
        updateFormData("items", next);
    };

    const paymentLabel = (status: string | null | undefined, full: boolean) =>
        status === "cod" ? t("orderDetail.payment.cod")
            : status === "prepaid" ? t(full ? "orderDetail.payment.prepaidFull" : "orderDetail.payment.prepaid")
                : status === "partial" ? t(full ? "orderDetail.payment.partialFull" : "orderDetail.payment.partial")
                    : t("orderDetail.pending");

    const row = "flex items-center justify-between gap-3 px-4 py-1.5 text-[13px]";

    return (
        <section className="shrink-0 overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]" data-order-window-products="">
            <div className="flex items-center gap-2 px-4 py-3">
                <h2 className="text-sm font-bold text-foreground">{t("orderDetail.products")}</h2>
                <span className="text-xs text-muted tabular-nums"><bdi dir={dir}>{items.length} {t("orderDetail.item")}</bdi></span>
                {isEditing && (
                    <button
                        type="button"
                        onClick={handleAddItem}
                        className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-green-300 bg-green-50 px-3 text-xs font-semibold text-green-800 transition-colors hover:bg-green-100 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {t("orderDetail.addProduct")}
                    </button>
                )}
            </div>

            <div className="divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">
                {items.length === 0 && <div className="p-6 text-center text-sm text-muted">{t("orderDetail.noItems")}</div>}
                {items.map((item, index) => (
                    <div key={index} className="flex items-center gap-3 px-4 py-3">
                        {item.image_url ? (
                            <img loading="lazy" decoding="async" src={item.image_url} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                        ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--background)]">
                                <Package className="h-5 w-5 text-muted" />
                            </div>
                        )}
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-bold text-foreground">{orderItemLabel(item)}</p>
                                {!isEditing && item.is_open_box && (
                                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                                        {t("orderDetail.openBox")}
                                    </span>
                                )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-muted tabular-nums">
                                {!isEditing && <span>×{item.quantity}</span>}
                                {!isEditing && <span aria-hidden="true">·</span>}
                                <span>{formatIQD(item.price)}</span>
                                {isEditing && (
                                    <button
                                        type="button"
                                        onClick={() => toggleOpenBox(index)}
                                        aria-pressed={Boolean(item.is_open_box)}
                                        className={cn(OW_CHIP_BTN, "h-[22px] rounded-[7px] px-2 text-[11.5px]", item.is_open_box && "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200")}
                                    >
                                        {item.is_open_box ? t("orderDetail.openBox") : t("orderDetail.newBox")}
                                    </button>
                                )}
                            </div>
                        </div>
                        {isEditing && (
                            <div className="flex h-9 shrink-0 items-center rounded-xl border border-[var(--ow-line)]">
                                <button
                                    type="button"
                                    onClick={() => handleUpdateItemQuantity(index, item.quantity - 1)}
                                    disabled={item.quantity <= 1}
                                    className="flex h-full w-9 items-center justify-center rounded-l-xl text-foreground hover:bg-[var(--background)] disabled:opacity-35"
                                    aria-label={t("orderWindow.items.less")}
                                >
                                    <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="w-7 text-center text-sm font-bold tabular-nums text-foreground">{item.quantity}</span>
                                <button
                                    type="button"
                                    onClick={() => handleUpdateItemQuantity(index, item.quantity + 1)}
                                    className="flex h-full w-9 items-center justify-center rounded-r-xl text-foreground hover:bg-[var(--background)]"
                                    aria-label={t("orderWindow.items.more")}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        )}
                        <span className={cn("shrink-0 text-right text-[15px] font-bold tabular-nums text-foreground", isEditing && "w-[104px]")}>
                            {formatIQD(item.price * item.quantity)}
                        </span>
                        {isEditing && (
                            <button
                                type="button"
                                onClick={() => handleRemoveItem(index)}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
                                title={t("orderDetail.deleteItem")}
                                aria-label={t("orderDetail.deleteItem")}
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                ))}
            </div>

            {isEditing ? (
                <>
                    <div className="flex flex-col gap-2.5 border-t border-[var(--card-border)] px-4 py-3">
                        <DiscountPresetSelector items={currentItems()} currentDiscount={editedDiscount} onDiscountChange={setDiscount} />
                        <label className="flex items-center justify-between gap-3 text-[13px] text-muted">
                            {t("orderDetail.customDiscount")}
                            <span className="flex items-center gap-2">
                                <input
                                    type="number"
                                    value={editedDiscount}
                                    onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                                    className={cn(OW_FIELD, "w-36 text-right tabular-nums")}
                                    placeholder="0"
                                />
                                <span className="text-xs">{t("common.iqd")}</span>
                            </span>
                        </label>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--card-border)] px-4 py-3">
                        <span className="text-[13px] text-muted">{t("orderDetail.paymentStatus")}</span>
                        <div className="flex flex-wrap items-center gap-3">
                            <div role="group" aria-label={t("orderDetail.paymentStatus")} className="inline-flex h-9 items-center rounded-xl border border-[var(--ow-line)] p-0.5">
                                {PAYMENT_STATUSES.map((status) => (
                                    <button
                                        key={status}
                                        type="button"
                                        aria-pressed={paymentStatus === status}
                                        onClick={() => updateFormData("payment_status", status)}
                                        className={cn(
                                            "h-full rounded-[10px] px-3 text-xs font-semibold transition-colors",
                                            paymentStatus === status ? "bg-[var(--ink)] text-white" : "text-foreground hover:bg-[var(--background)]",
                                        )}
                                    >
                                        {paymentLabel(status, false)}
                                    </button>
                                ))}
                            </div>
                            <GiftToggle
                                value={formData.is_gift ?? order.is_gift ?? false}
                                onChange={(isGift) => updateFormData("is_gift", isGift)}
                                collectsCash={paymentStatus === "cod"}
                            />
                        </div>
                    </div>
                    <label className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] bg-[var(--ow-soft)] px-4 py-3">
                        <span className="text-sm font-bold text-foreground">{t("orderDetail.itemsAfterDiscount")}</span>
                        <span className="flex items-center gap-2">
                            <input
                                type="number"
                                value={editedPrice}
                                onChange={(e) => setPrice(Number(e.target.value) || 0)}
                                className={cn(OW_FIELD, "h-11 w-40 text-right text-xl font-extrabold tabular-nums")}
                                placeholder="0"
                            />
                            <span className="text-xs text-muted">{t("common.iqd")}</span>
                        </span>
                    </label>
                </>
            ) : (
                <>
                    {(receipt.discount > 0 || refundFeeKept > 0 || (!order.is_return && receipt.delivery > 0)) && (
                        <div className="border-t border-[var(--card-border)] py-1.5">
                            {receipt.discount > 0 && !order.is_return && (
                                <div className={row}>
                                    <span className="text-muted">{t("orderWindow.items.subtotal")}</span>
                                    <span className="font-semibold tabular-nums text-foreground">{formatIQD(receipt.subtotal)}</span>
                                </div>
                            )}
                            {receipt.discount > 0 && (
                                <div className={row}>
                                    <span className="text-muted">{t("orderWindow.items.discount")}</span>
                                    <DiscountBadge price={Number(order.price)} discountAmount={receipt.discount} className="px-2.5 py-1 text-xs" />
                                </div>
                            )}
                            {/* A refund keeps its pickup fee: named here, so the total equals the banner's payout. */}
                            {refundFeeKept > 0 && (
                                <div className={row} data-refund-fee-row>
                                    <span className="text-muted">{t("orderDetail.returnFee")}</span>
                                    <span className="font-semibold tabular-nums text-foreground">{formatIQD(refundFeeKept)}</span>
                                </div>
                            )}
                            {!order.is_return && receipt.delivery > 0 && (
                                <div className={row} data-delivery-fee-row>
                                    <span className="text-muted">{t("orderDetail.deliveryFee")}</span>
                                    <span className="font-semibold tabular-nums text-foreground">{formatIQD(receipt.delivery)}</span>
                                </div>
                            )}
                        </div>
                    )}
                    <div className="border-t border-[var(--card-border)] bg-[var(--ow-soft)] px-4 py-3.5">
                        <div className="flex items-center justify-between gap-3">
                            <span className="flex flex-wrap items-center gap-2.5">
                                <span className="text-sm font-bold text-foreground">{t("orderDetail.grandTotal")}</span>
                                {/* How it is paid: information, so a tinted pill with no border. */}
                                <span
                                    className={cn(
                                        "rounded-full px-2.5 py-1 text-xs font-semibold",
                                        order.payment_status === "prepaid" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200"
                                            : order.payment_status === "cod" ? "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200"
                                                : order.payment_status === "partial" ? "bg-blue-100 text-blue-800 dark:bg-blue-400/15 dark:text-blue-200"
                                                    : "bg-gray-100 text-gray-800 dark:bg-white/10 dark:text-gray-200",
                                    )}
                                >
                                    {paymentLabel(order.payment_status, true)}
                                </span>
                                <GiftChip isGift={order.is_gift} />
                            </span>
                            <span className="text-2xl font-extrabold tabular-nums text-foreground">
                                {/* 0 − payout, not −payout: a payout of 0 would print as "-IQD 0". */}
                                {formatIQD(order.is_return ? 0 - computeRefundPayout(order) : receipt.total)}
                            </span>
                        </div>
                        {refundFeeOver > 0 && (
                            <p className="mt-1 text-xs text-muted" data-refund-fee-over>
                                <bdi dir={dir}>{t("orderDetail.returnFeeOver", { amount: formatIQD(refundFeeOver) })}</bdi>
                            </p>
                        )}
                    </div>
                    <OrderAdProfit order={order} variant="inline" />
                </>
            )}
        </section>
    );
}
