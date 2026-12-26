"use client";

import { Package, Sparkles } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { isOfferLine, offerMarkOf } from "@scheniders/shared";
import { CreditWaitingLine } from "@/components/customers/credit/credit-waiting-line";
import { BIG_DIGITS } from "@/components/mobile/shell/phone-look";
import type { OrderDetailsView } from "@/components/orders/order-details/use-order-details-model";
import { LineNoteText } from "@/components/orders/order-window/line-note";
import type { ZoomedImage } from "@/components/orders/order-window/photo-zoom";
import { ShortLineMenu } from "@/components/orders/order-window/short-line-menu";
import { LineSerials } from "@/components/serials/line-serials";
import { useLanguage } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import { useLinePhoto } from "@/hooks/use-product-photos";
import { useOrderLineSerials } from "@/hooks/use-order-line-serials";
import { useShortLines } from "@/hooks/use-short-lines";
import { mergeOrderItems, orderUnitCount } from "@/lib/merge-order-items";
import { computeRefundPayout, orderReceipt, refundFeeOverItems } from "@/lib/order-money";
import { orderItemLabel } from "@/lib/orders/item-label";
import { stockLineKey } from "@/lib/orders/short-lines";
import { cn, formatIQD, formatIQDChange } from "@/lib/utils";
import type { OrderItem } from "@/types/order";
import { OrderSection } from "./parts";

/** Where an offer line came from, and the offer's name when it has one. */
function OfferTag({ item }: { item: OrderItem }) {
    const { t } = useLanguage();
    if (!isOfferLine(item)) return null;
    const mark = offerMarkOf(item);
    const placement = mark?.placement ?? (item.added_after_order === "confirm_helper" ? "confirm_helper" : "after_order");
    return (
        <span data-testid="order-line-offer" className="inline-flex max-w-full items-center gap-1 rounded-full bg-foreground/[0.06] px-2.5 py-1 text-[13px] font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t(`orderDetail.offer.${placement}`)}{mark?.name ? ` · ${mark.name}` : ""}</span>
        </span>
    );
}

function MoneyRow({ label, value, ...props }: { label: string; value: string; "data-delivery-fee-row"?: string; "data-refund-fee-row"?: string; "data-credit-row"?: string }) {
    return (
        <div className="flex items-center justify-between gap-4 py-1.5 text-[16px]" {...props}>
            <span className="text-[var(--foreground-muted)]">{label}</span>
            <bdi className="font-semibold tabular-nums text-foreground">{value}</bdi>
        </div>
    );
}

function LinePhoto({ item, label, onZoom }: { item: OrderItem; label: string; onZoom: (image: ZoomedImage) => void }) {
    const { t } = useLanguage();
    const { src, onError } = useLinePhoto(item);
    if (!src) return <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[20px] bg-foreground/[0.06] text-[var(--foreground-muted)]"><Package className="h-7 w-7" /></span>;
    return (
        <button type="button" onClick={() => onZoom({ src, label })} aria-label={`${t("orderWindow.items.zoom")}: ${label}`} className="h-[72px] w-[72px] shrink-0">
            <ThumbImg size={144} loading="lazy" decoding="async" src={src} alt="" onError={onError} className="h-full w-full rounded-[20px] object-cover" />
        </button>
    );
}

/** What is in the parcel, and how its money adds up to what the customer pays. */
export function OrderProducts({ m, onZoom }: { m: OrderDetailsView; onZoom: (image: ZoomedImage) => void }) {
    const { order, credit, handleEdit, handleReplaceItem, handleRemoveItem, handleSendLineLater } = m;
    const { t } = useLanguage();
    const amount = useLineAmount();
    // Lines stored once per unit (historical LightFunnels orders) read as one line × N.
    const items = mergeOrderItems(order.items);
    const units = orderUnitCount(order.items) ?? 0;
    const lineSerials = useOrderLineSerials(order, items);
    const { short, stock } = useShortLines(order.status, order.items);

    /** Starts an edit and changes one stored line in it; the merchant still saves it. */
    const fixLine = (line: OrderItem, change: (index: number) => void) => {
        const index = (order.items ?? []).findIndex((stored) => stockLineKey(stored) === stockLineKey(line));
        if (index < 0) return;
        handleEdit();
        change(index);
    };

    const receipt = orderReceipt(order);
    // The customer's sorry credit is inside the discount: a line of its own, and the shop's discount without it.
    const shopDiscount = receipt.discount - credit;
    const isReturn = Boolean(order.is_return);
    // The pickup fee a refund keeps, and what it is over the items when they do not cover it.
    const feeKept = isReturn ? Math.max(0, Math.round(Number(order.delivery_fee) || 0)) : 0;
    const feeOver = isReturn ? refundFeeOverItems(order) : 0;
    const addsUp = !isReturn && (receipt.discount > 0 || receipt.delivery > 0);

    return (
        <OrderSection
            title={t("orderDetail.products")}
            aside={units > 1 && <span className="text-[15px] font-semibold tabular-nums text-[var(--foreground-muted)]">{t("manyItems.peek.pieces", { count: units })}</span>}
        >
            {items.length === 0 && <p className="py-4 text-[16px] text-[var(--foreground-muted)]">{t("orderDetail.noItems")}</p>}
            <ul>
                {items.map((item, index) => {
                    const label = orderItemLabel(item);
                    const many = item.quantity > 1 || amount.isAmount(item);
                    const shortLine = short.get(stockLineKey(item));
                    return (
                        <li key={index} className="flex gap-3.5 py-2.5" data-order-line="">
                            <LinePhoto item={item} label={label} onZoom={onZoom} />
                            <div className="min-w-0 flex-1 self-center">
                                <div className="flex items-start justify-between gap-3">
                                    <p dir="auto" className="text-page-side line-clamp-2 min-w-0 text-[17px] font-bold leading-snug text-foreground">{label}</p>
                                    <bdi className="shrink-0 text-[17px] font-extrabold tabular-nums leading-snug text-foreground">{formatIQD(item.price * item.quantity)}</bdi>
                                </div>
                                {(many || item.is_open_box || isOfferLine(item) || shortLine) && (
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                        {many && (
                                            <>
                                                <bdi data-testid="line-amount" className="rounded-full bg-foreground px-2.5 py-0.5 text-[15px] font-extrabold tabular-nums text-[var(--card-bg)]">{amount.qty(item)}</bdi>
                                                <bdi className="text-[15px] tabular-nums text-[var(--foreground-muted)]">{amount.price(item)}</bdi>
                                            </>
                                        )}
                                        {item.is_open_box && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[13px] font-semibold text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">{t("orderDetail.openBox")}</span>}
                                        {shortLine && (
                                            <ShortLineMenu
                                                line={item}
                                                left={shortLine.left}
                                                stock={stock}
                                                canAct={!order.is_return && !order.is_replacement}
                                                onSwap={(next) => fixLine(item, (i) => handleReplaceItem(i, next))}
                                                onDrop={() => fixLine(item, handleRemoveItem)}
                                                onLater={() => fixLine(item, handleSendLineLater)}
                                            />
                                        )}
                                        <OfferTag item={item} />
                                    </div>
                                )}
                                <LineNoteText note={item.note} className="text-[14px]" />
                                <LineSerials
                                    view={lineSerials.views[index]}
                                    quantity={item.quantity}
                                    canWrite={lineSerials.canWrite}
                                    onAdd={(raw, sure) => lineSerials.add(item, raw, sure)}
                                    onDrop={(serial) => lineSerials.drop(item, serial)}
                                />
                            </div>
                        </li>
                    );
                })}
            </ul>

            <div className="mt-2 border-t border-dashed border-[var(--card-border)] pt-3">
                {addsUp && <MoneyRow label={t("orderWindow.items.subtotal")} value={formatIQD(receipt.subtotal)} />}
                {shopDiscount > 0 && <MoneyRow label={t("orderWindow.items.discount")} value={formatIQDChange(-shopDiscount)} />}
                {credit > 0 && <MoneyRow data-credit-row="" label={t("credit.title")} value={formatIQDChange(-credit)} />}
                {!isReturn && receipt.delivery > 0 && <MoneyRow data-delivery-fee-row="" label={t("orderDetail.deliveryFee")} value={formatIQD(receipt.delivery)} />}
                {feeKept > 0 && <MoneyRow data-refund-fee-row="" label={t("orderDetail.returnFee")} value={formatIQD(feeKept)} />}
                <div className="flex items-baseline justify-between gap-4 pt-1.5">
                    <span className="text-[17px] font-bold text-foreground">{t("orderDetail.grandTotal")}</span>
                    {/* 0 − payout, not −payout: a payout of 0 would print as a minus zero. */}
                    <bdi data-testid="phone-order-total" className={cn(BIG_DIGITS, "text-[24px] font-extrabold text-foreground")}>{formatIQD(isReturn ? 0 - computeRefundPayout(order) : receipt.total)}</bdi>
                </div>
                <CreditWaitingLine order={order} credit={credit} />
                {feeOver > 0 && <p data-refund-fee-over="" className="pt-1 text-[14px] text-[var(--foreground-muted)]">{t("orderDetail.returnFeeOver", { amount: formatIQD(feeOver) })}</p>}
            </div>
        </OrderSection>
    );
}
