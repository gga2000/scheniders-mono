"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { Order, OrderItem } from "@/types/order";
import { cn, formatIQD, formatIQDChange } from "@/lib/utils";
import { Package, Sparkles, X } from "lucide-react";
import { DiscountBadge } from "./discount-badge";
import { DiscountPresetSelector } from "./discount-preset-selector";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderItemLabel } from "@/lib/orders/item-label";
import { offerMarkOf, isOfferLine } from "@scheniders/shared";
import { computeRefundPayout, orderReceipt, refundFeeOverItems } from "@/lib/order-money";
import { CreditWaitingLine } from "@/components/customers/credit/credit-waiting-line";

interface OrderItemsEditorProps {
    isEditing: boolean;
    // ARCH-3: these were `any`, which is why every read of `items` below needed
    // an `as any[]` cast. Typing the props removes the casts rather than
    // silencing them.
    order: Order;
    formData: Partial<Order>;
    /** The customer's sorry credit inside the order's discount (useOrderDetailsForm). */
    credit: number;
    updateFormData: (key: string, value: unknown) => void;
    handleAddItem: () => void;
    handleUpdateItemQuantity: (index: number, newQuantity: number) => void;
    handleRemoveItem: (index: number) => void;
}

export function OrderItemsEditor({
    isEditing,
    order,
    formData,
    credit,
    updateFormData,
    handleAddItem,
    handleUpdateItemQuantity,
    handleRemoveItem
}: OrderItemsEditorProps) {
    const { t } = useLanguage();

    const displayValue = <K extends keyof Order>(key: K): Order[K] | undefined => {
        if (isEditing && formData[key] !== undefined) {
            return formData[key];
        }
        return order?.[key];
    };

    /** The item list being edited, or the saved one when not editing. */
    const currentItems = (): OrderItem[] => formData.items ?? order.items ?? [];

    /**
     * Lines on screen. While editing, the raw stored lines — every action below
     * addresses a line by its index in that array. Read-only, lines stored once
     * per unit (historical LightFunnels orders) are shown as one line × N.
     */
    const itemsToShow: OrderItem[] = isEditing ? currentItems() : mergeOrderItems(order.items);

    /** The pickup fee a refund keeps (its delivery_fee), shown as its own line; 0 on other orders. */
    const refundFeeKept = order.is_return ? Math.max(0, Math.round(Number(order.delivery_fee) || 0)) : 0;
    /**
     * A refund whose kept fee is more than its items totals 0 (the payout cannot
     * go below it), under lines that read −3,000 and 5,000: say why, and by how much.
     */
    const refundFeeOver = order.is_return ? refundFeeOverItems(order) : 0;

    /**
     * What the customer pays: `price` holds the items after discount WITHOUT
     * delivery (lib/order-money), so a total of `price` alone told the merchant
     * 35,000 for an order the courier collects 40,000 on. Delivery gets its own
     * line and the total adds it, the same sum the card's courier collects.
     */
    const receipt = orderReceipt(order);

    const discount = Math.max(0, Number(displayValue("discount_amount")) || 0);
    const creditInIt = Math.min(credit, discount);
    /** The shop's own discount. The customer's credit is beside it on its own line, and stays whatever this becomes. */
    const shopDiscount = discount - creditInIt;
    const setShopDiscount = (amount: number) => {
        const subtotal = currentItems().reduce((sum, item) => sum + (item.price * item.quantity), 0);
        const next = Math.min(subtotal, amount + credit);
        updateFormData("discount_amount", next);
        updateFormData("price", subtotal - next);
    };

    const toggleOpenBox = (index: number) => {
        const items = [...currentItems()];
        items[index] = { ...items[index], is_open_box: !items[index].is_open_box };
        updateFormData("items", items);
    };

    return (
        <div className="bg-[var(--background)] rounded-xl border border-[var(--card-border)] overflow-hidden order-detail-items">
            <div className="flex items-center gap-3 px-4 py-3 bg-[var(--background)] border-b border-[var(--card-border)]">
                <Package className="h-4 w-4 text-muted" />
                <span className="font-semibold text-foreground">{t("orderDetail.products")}</span>
                <span className="text-xs text-muted">
                    {itemsToShow.length} {t("orderDetail.item")}
                </span>
                {/* Add Product Button */}
                {isEditing && (
                    <button
                        className="ml-auto px-3 py-1.5 text-xs font-medium bg-green-50 border border-green-200 text-green-700 rounded-lg hover:bg-green-100 transition-all flex items-center gap-1"
                        onClick={handleAddItem}
                    >
                        <span className="text-sm">+</span> {t("orderDetail.addProduct")}
                    </button>
                )}
            </div>
            <div className="divide-y divide-[var(--card-border)]">
                {itemsToShow.length > 0 ? (
                    itemsToShow.map((item, index) => (
                        <div key={index} className="flex items-center gap-3 p-3 hover:bg-[var(--background)] transition-colors group">
                            {/* Product image */}
                            {item.image_url ? (
                                <ThumbImg size={48} loading="lazy" decoding="async" src={item.image_url} alt={item.name} className="w-12 h-12 rounded-lg object-cover" />
                            ) : (
                                <div className="w-12 h-12 rounded-lg bg-[var(--background)] flex items-center justify-center">
                                    <Package className="w-5 h-5 text-muted" />
                                </div>
                            )}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <p className="font-medium text-foreground truncate">{orderItemLabel(item)}</p>
                                    {isEditing ? (
                                        <button
                                            onClick={() => toggleOpenBox(index)}
                                            className={cn(
                                                "shrink-0 px-1.5 py-0.5 rounded-full text-[11px] font-semibold transition-all",
                                                item.is_open_box
                                                    ? "bg-amber-100 text-amber-700"
                                                    : "bg-gray-100 text-gray-400 hover:bg-gray-200 dark:bg-white/10 dark:text-muted-foreground dark:hover:bg-white/15"
                                            )}
                                        >
                                            {item.is_open_box ? t("orderDetail.openBox") : t("orderDetail.newBox")}
                                        </button>
                                    ) : item.is_open_box ? (
                                        <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700">
                                            {t("orderDetail.openBox")}
                                        </span>
                                    ) : null}
                                </div>
                                <OfferLineTag item={item} />
                                <div className="flex items-center gap-2 text-xs text-muted">
                                    {isEditing ? (
                                        <div className="flex items-center gap-1">
                                            <button
                                                onClick={() => handleUpdateItemQuantity(index, item.quantity - 1)}
                                                className="w-5 h-5 rounded bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
                                                disabled={item.quantity <= 1}
                                            >
                                                -
                                            </button>
                                            <span className="w-6 text-center font-medium">{item.quantity}</span>
                                            <button
                                                onClick={() => handleUpdateItemQuantity(index, item.quantity + 1)}
                                                className="w-5 h-5 rounded bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
                                            >
                                                +
                                            </button>
                                        </div>
                                    ) : (
                                        <span>×{item.quantity}</span>
                                    )}
                                    <span>•</span>
                                    <span>{formatIQD(item.price)}</span>
                                </div>
                            </div>
                            <span className="font-bold text-foreground font-mono">
                                {formatIQD(item.price * item.quantity)}
                            </span>
                            {/* Remove Button - Show when editing */}
                            {isEditing && (
                                <button
                                    className="w-8 h-8 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 transition-all flex items-center justify-center"
                                    onClick={() => handleRemoveItem(index)}
                                    title={t("orderDetail.deleteItem")}
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    ))
                ) : (
                    <div className="p-6 text-center text-muted">{t("orderDetail.noItems")}</div>
                )}
            </div>
            {/* Discount + Total */}
            <div className="border-t border-[var(--card-border)]">
                {/* Discount Preset Selector (Edit Mode Only) */}
                {isEditing && (
                    <div className="px-4 py-3">
                        <DiscountPresetSelector items={currentItems()} currentDiscount={shopDiscount} onDiscountChange={setShopDiscount} />
                    </div>
                )}
                {/* Discount Row */}
                <div className="flex items-center justify-between px-4 py-2">
                    <span className="text-sm text-muted">{t("orderDetail.customDiscount")}</span>
                    {isEditing ? (
                        <input
                            type="number"
                            value={shopDiscount}
                            onChange={(e) => setShopDiscount(Number(e.target.value) || 0)}
                            className="w-24 px-2 py-1 text-right bg-[var(--background)] border border-[var(--card-border)] rounded-lg text-foreground font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[var(--card-border)]"
                            placeholder="0"
                        />
                    ) : (
                        shopDiscount > 0 ? (
                            <DiscountBadge
                                price={Number(order.price) + creditInIt}
                                discountAmount={shopDiscount}
                                className="text-xs px-2.5 py-1"
                            />
                        ) : (
                            <span className="font-mono text-muted">—</span>
                        )
                    )}
                </div>
                {creditInIt > 0 && (
                    <div className="flex items-center justify-between px-4 py-2" data-credit-row>
                        <span className="text-sm text-muted">{t("credit.title")}</span>
                        <span className="font-mono text-sm text-foreground">{formatIQDChange(-creditInIt)}</span>
                    </div>
                )}
                {/* A refund keeps its pickup fee: named here, so the total equals the banner's
                    payout instead of the items alone (critic r18: −39,750 above, −44,750 here). */}
                {!isEditing && refundFeeKept > 0 && (
                    <div className="flex items-center justify-between px-4 py-2" data-refund-fee-row>
                        <span className="text-sm text-muted">{t("orderDetail.returnFee")}</span>
                        <span className="font-mono text-sm text-foreground">{formatIQD(refundFeeKept)}</span>
                    </div>
                )}
                {!order.is_return && receipt.delivery > 0 && (
                    <div className="flex items-center justify-between px-4 py-2" data-delivery-fee-row>
                        <span className="text-sm text-muted">{t("orderDetail.deliveryFee")}</span>
                        <span className="font-mono text-sm text-foreground">{formatIQD(receipt.delivery)}</span>
                    </div>
                )}
                {/* Total */}
                <div className="flex items-center justify-between px-4 py-3 bg-[var(--background)]">
                    <span className="font-semibold text-foreground">{isEditing ? t("orderDetail.itemsAfterDiscount") : t("orderDetail.grandTotal")}</span>
                    {isEditing ? (
                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                value={(displayValue("price") as number) || 0}
                                onChange={(e) => {
                                    const newPrice = Number(e.target.value) || 0;
                                    const items = currentItems();
                                    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
                                    updateFormData("price", newPrice);
                                    updateFormData("discount_amount", Math.max(0, subtotal - newPrice));
                                }}
                                className="w-28 px-3 py-1.5 text-right bg-white border border-[var(--card-border)] rounded-lg text-foreground font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-200"
                                placeholder="0"
                            />
                            <span className="text-xs text-muted">{t("common.iqd")}</span>
                        </div>
                    ) : (
                        <span className="text-lg font-bold text-foreground font-mono">
                            {/* 0 − payout, not −payout: a payout of 0 would print as "-IQD 0". */}
                            {formatIQD(order.is_return ? 0 - computeRefundPayout(order) : receipt.total)}
                        </span>
                    )}
                </div>
                {!isEditing && (
                    <div className="bg-[var(--background)] px-4 pb-3 empty:hidden">
                        <CreditWaitingLine order={order} credit={credit} />
                    </div>
                )}
                {!isEditing && refundFeeOver > 0 && (
                    <p className="px-4 pb-3 -mt-1.5 bg-[var(--background)] text-xs text-muted" data-refund-fee-over>
                        {t("orderDetail.returnFeeOver", { amount: formatIQD(refundFeeOver) })}
                    </p>
                )}
            </div>
        </div>
    );
}

/** «انضاف بعد الطلب · انفوي بـ 19,000»: where an offer line came from, and
 *  the offer's name when it has one. */
function OfferLineTag({ item }: { item: OrderItem }) {
    const { t } = useLanguage();
    if (!isOfferLine(item)) return null;
    const mark = offerMarkOf(item);
    const placement = mark?.placement ?? (item.added_after_order === "confirm_helper" ? "confirm_helper" : "after_order");
    return (
        <p className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full bg-[#121212] px-2 py-0.5 text-[11px] font-semibold text-[#EFFF00] dark:bg-[#EFFF00]/15" dir="auto" data-testid="order-line-offer">
            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">
                {t(`orderDetail.offer.${placement}`)}
                {mark?.name ? ` · ${mark.name}` : ""}
            </span>
        </p>
    );
}
