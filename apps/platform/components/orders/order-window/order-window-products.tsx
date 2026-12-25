"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLineAmount } from "@/hooks/use-line-amount";
import { Banknote, Minus, Package, Plus, Trash2, ZoomIn } from "lucide-react";
import type { OrderItem } from "@/types/order";
import { cn, formatIQD, formatIQDChange } from "@/lib/utils";
import { useTextDir } from "@/hooks/use-language";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderItemLabel } from "@/lib/orders/item-label";
import { computeCodAmount, computeRefundPayout, isPrepaid, orderReceipt, refundFeeOverItems } from "@/lib/order-money";
import { discountShare, inferDiscountRule } from "@/lib/orders/discount-rule";
import { GiftChip } from "../card/gift-chip";
import { QuickAddRow } from "../quick-add-row";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OrderWindowTotal } from "./order-window-total";
import { OrderWindowDiscount } from "./order-window-discount";
import { editAt, SectionTitle } from "./order-window-section";
import { OrderWindowPayment, paymentLine } from "./order-window-payment";
import { OW_CARD, OW_CHIP_BTN } from "./ui";
import { AfterSaleAmount } from "../after-sale-amount";
import { useAfterSaleTotals } from "@/hooks/use-after-sale-totals";
import { afterSaleAmountBounds } from "@/lib/after-sale/amount-bounds";
import { useShortLines } from "@/hooks/use-short-lines";
import { stockLineKey } from "@/lib/orders/short-lines";
import type { ZoomedImage } from "./photo-zoom";
import { ShortLineMenu } from "./short-line-menu";
import { LineNoteButton, LineNoteField, LineNoteText, useOpenNotes } from "./line-note";
import { useLineProfits } from "@/hooks/use-line-profits";
import { useOrderLineSerials } from "@/hooks/use-order-line-serials";
import { LineSerials } from "@/components/serials/line-serials";
import { CreditWaitingLine } from "@/components/customers/credit/credit-waiting-line";
import { useLineFloors } from "@/hooks/use-floor-prices";
import { floorRoom } from "@/lib/orders/floor-room";
import { LineFloor } from "./line-floor";
import { LINE_TABLE_FROM, totalPieces } from "@/lib/orders/fold-lines";

/** Before the parcel leaves, the customer may still ask for less. */
const BARGAIN_STATUSES: ReadonlySet<string> = new Set(["new", "contacted", "no_response"]);

const itemsSubtotal = (items: OrderItem[]) => items.reduce((sum, item) => sum + item.price * item.quantity, 0);

/**
 * The products card of the order window: the lines, the receipt (discount,
 * fees, total, how it is paid) and, where the store tracks ads, the profit.
 * Editing swaps the same rows for controls; nothing moves.
 */
export function OrderWindowProducts({ m, onZoom }: { m: OrderDetailsView; onZoom: (image: ZoomedImage) => void }) {
    const dir = useTextDir();
    const amount = useLineAmount();
    const { order, isEditing, formData, updateFormData, handleEdit, handleAddItem, handleProductSelect, handleUpdateItemQuantity, handleRemoveItem, handleReplaceItem, handleSendLineLater, handleItemNote, joinedAt, discountRule, applyDiscountRule, credit, setOrderTotal, t } = m;

    /** The item list being edited, or the saved one when not editing. */
    const currentItems = (): OrderItem[] => formData.items ?? order.items ?? [];
    // While editing, the raw stored lines: every action addresses a line by its
    // index there. Read-only, lines stored once per unit show as one line × N.
    const items = isEditing ? currentItems() : mergeOrderItems(order.items);
    // The serial number of each piece (idea 20), read beside the saved lines; editing the order hides it.
    const lineSerials = useOrderLineSerials(order, items);
    // The short line of a many-line order, with its three ways out (ideas 8 and 9).
    // Stock is read against the saved order; an edit in progress is not checked.
    const { short, stock } = useShortLines(order.status, order.items);
    const canFixShort = !order.is_return && !order.is_replacement;
    /** The stored line's place, for the actions that address lines by index. */
    const rawIndex = (line: OrderItem) => currentItems().findIndex((l) => stockLineKey(l) === stockLineKey(line));
    const startEdit = () => { if (!isEditing) handleEdit(); };
    // Ideas 6, 17, 19: a tight table from four lines, what each line earns, a note per line.
    const dense = items.length >= LINE_TABLE_FROM;
    const saved = order.items ?? [];
    const lineProfits = useLineProfits(order, saved);
    // Profit is worked out on the saved lines; shown only where they are the lines on screen.
    const profitAt = (index: number) => (!isEditing && items.length === saved.length ? lineProfits[index] ?? null : null);
    const notes = useOpenNotes();
    // «آخر سعر»: how low staff may go, while the price can still be talked about.
    const floors = useLineFloors(items, !order.is_return && !order.is_replacement && (isEditing || BARGAIN_STATUSES.has(order.status)));

    // `price` is the items after discount WITHOUT delivery (lib/order-money).
    const receipt = orderReceipt(order);
    // The customer's sorry credit is inside the discount: shown as its own line, and the shop's discount without it.
    const shopDiscount = receipt.discount - credit;
    /** The pickup fee a refund keeps, shown as its own line; 0 on other orders. */
    const refundFeeKept = order.is_return ? Math.max(0, Math.round(Number(order.delivery_fee) || 0)) : 0;
    const refundFeeOver = order.is_return ? refundFeeOverItems(order) : 0;

    const editedWholeDiscount = Number(formData.discount_amount ?? order.discount_amount) || 0;
    const editedCredit = Math.min(credit, editedWholeDiscount);
    const editedDiscount = editedWholeDiscount - editedCredit;
    const editedPrice = Number(formData.price ?? order.price) || 0;
    const editedSubtotal = itemsSubtotal(currentItems());
    // A refund order hands money back; its pickup fee is not something the customer pays on top.
    const delivery = order.is_return ? 0 : receipt.delivery;
    const paymentStatus = (isEditing ? formData.payment_status : undefined) || order.payment_status;
    const isGift = formData.is_gift ?? order.is_gift ?? false;
    /** What the courier would collect on delivery, with the edits as they stand. */
    const codAmount = computeCodAmount({ ...order, price: editedPrice, is_gift: isGift, payment_status: "cod" });
    const savedDiscountIsRoundOff = inferDiscountRule(shopDiscount, receipt.subtotal, receipt.delivery).kind === "round";

    // A refund or replacement is edited by its amount, not by a discount (Ali, 14 Dec 2026).
    const isAfterSale = Boolean(order.is_return || order.is_replacement);
    const { data: afterSaleTotals } = useAfterSaleTotals(order, isEditing && isAfterSale);
    const afterSaleBounds = afterSaleTotals
        ? afterSaleAmountBounds({ ...order, price: editedPrice }, afterSaleTotals, editedSubtotal)
        : null;

    const toggleOpenBox = (index: number) => {
        const next = [...currentItems()];
        next[index] = { ...next[index], is_open_box: !next[index].is_open_box };
        updateFormData("items", next);
    };

    const row = "flex items-center justify-between gap-3 px-[18px] py-1.5 text-[13px]";
    const photo = "h-14 w-14 shrink-0 rounded-[13px]";

    return (
        <section
            className={cn(OW_CARD, "shrink-0 overflow-hidden")}
            data-order-window-products=""
            onDoubleClick={isEditing ? undefined : (event) => {
                // The photo opens large on its own press; only the rest of the card starts an edit.
                if ((event.target as HTMLElement).closest("button")) return;
                editAt(handleEdit);
            }}
        >
            <div className="flex min-h-[52px] items-center gap-2 px-[18px] py-2">
                <h2>
                    <SectionTitle tone="products" icon={<Package />} className="text-[15px] text-foreground">{t("orderDetail.products")}</SectionTitle>
                </h2>
                <span className="text-xs text-muted tabular-nums">
                    <bdi dir={dir}>{items.length} {t("orderDetail.item")}{dense && ` · ${t("manyItems.peek.pieces", { count: totalPieces(items) })}`}</bdi>
                </span>
                {isEditing && (
                    <button
                        type="button"
                        onClick={handleAddItem}
                        className="ms-auto inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-green-300 max-md:h-11 max-md:rounded-[14px] max-md:px-4 max-md:text-[15px] bg-green-50 px-3 text-xs font-semibold text-green-800 transition-colors hover:bg-green-100 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {t("orderDetail.addProduct")}
                    </button>
                )}
            </div>

            <div className="divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">
                {items.length === 0 && <div className="p-6 text-center text-sm text-muted">{t("orderDetail.noItems")}</div>}
                {items.map((item, index) => (
                    <div key={index} className={cn("flex items-center px-[18px] max-md:flex-wrap max-md:gap-y-2.5 max-md:py-3.5", dense ? "gap-3 py-1.5" : "gap-3.5 py-2.5")} data-order-line="">
                        {item.image_url ? (
                            // The photo opens large: the way to tell two bottles apart before packing.
                            <button
                                type="button"
                                onClick={() => onZoom({ src: item.image_url as string, label: orderItemLabel(item) })}
                                className={cn(dense ? "h-10 w-10 shrink-0 rounded-[10px]" : photo, "group relative cursor-zoom-in")}
                                title={t("orderWindow.items.zoom")}
                                aria-label={`${t("orderWindow.items.zoom")}: ${orderItemLabel(item)}`}
                            >
                                <ThumbImg size={56} loading="lazy" decoding="async" src={item.image_url} alt="" className={cn("h-full w-full object-cover", dense ? "rounded-[10px]" : "rounded-[13px]")} />
                                <span aria-hidden="true" className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-muted transition-colors group-hover:text-foreground">
                                    <ZoomIn className="h-3 w-3" />
                                </span>
                            </button>
                        ) : (
                            <div className={cn(dense ? "h-10 w-10 shrink-0 rounded-[10px]" : photo, "flex items-center justify-center bg-[var(--background)]")}>
                                <Package className={dense ? "h-4 w-4 text-muted" : "h-6 w-6 text-muted"} />
                            </div>
                        )}
                        <div className="min-w-0 flex-1 max-md:basis-[calc(100%-70px)]">
                            <div className="flex items-center gap-2 max-md:flex-wrap">
                                <p className={cn("truncate font-bold text-foreground max-md:line-clamp-2 max-md:whitespace-normal max-md:text-[17px]", dense ? "text-[13.5px]" : "text-[15px]")}>{orderItemLabel(item)}</p>
                                {isEditing && joinedAt === index && (
                                    <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800 dark:bg-green-500/15 dark:text-green-300" data-testid="line-joined">
                                        {t("manyItems.joined")}
                                    </span>
                                )}
                                {short.has(stockLineKey(item)) && (
                                    <ShortLineMenu
                                        line={item}
                                        left={short.get(stockLineKey(item))?.left ?? 0}
                                        stock={stock}
                                        canAct={canFixShort}
                                        onSwap={(next) => { const i = rawIndex(item); if (i < 0) return; startEdit(); handleReplaceItem(i, next); }}
                                        onDrop={() => { const i = rawIndex(item); if (i < 0) return; startEdit(); handleRemoveItem(i); }}
                                        onLater={() => { const i = rawIndex(item); if (i >= 0) handleSendLineLater(i); }}
                                    />
                                )}
                                {!isEditing && item.is_open_box && (
                                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                                        {t("orderDetail.openBox")}
                                    </span>
                                )}
                            </div>
                            <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted tabular-nums max-md:mt-1.5 max-md:text-[15px]", dense ? "mt-0.5" : "mt-1")}>
                                {!isEditing && (
                                    <span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-[11.5px] font-bold text-foreground" data-testid="line-amount">{amount.qty(item)}</span>
                                )}
                                <span className="whitespace-nowrap">{amount.price(item)}</span>
                                <LineFloor line={item} floor={floors[index] ?? null} />
                                {isEditing && (
                                    <button
                                        type="button"
                                        onClick={() => toggleOpenBox(index)}
                                        aria-pressed={Boolean(item.is_open_box)}
                                        className={cn(OW_CHIP_BTN, "h-[22px] rounded-[7px] px-2 text-[11.5px] max-md:h-9 max-md:rounded-[12px] max-md:px-3 max-md:text-[14px]", item.is_open_box && "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200")}
                                    >
                                        {item.is_open_box ? t("orderDetail.openBox") : t("orderDetail.newBox")}
                                    </button>
                                )}
                                {isEditing && !notes.isOpen(index, item.note) && <LineNoteButton onOpen={() => notes.openAt(index)} />}
                                {profitAt(index) !== null && (
                                    <span
                                        title={t("manyItems.profit.tip")}
                                        data-testid="line-profit"
                                        className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", (profitAt(index) ?? 0) < 0 ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300")}
                                    >
                                        <bdi dir={dir}>{t("manyItems.profit.line", { amount: formatIQD(profitAt(index) ?? 0) })}</bdi>
                                    </span>
                                )}
                            </div>
                            {isEditing
                                ? notes.isOpen(index, item.note) && <LineNoteField note={item.note ?? ""} onChange={(note) => handleItemNote(index, note)} />
                                : <LineNoteText note={item.note} />}
                            {!isEditing && (
                                <LineSerials
                                    view={lineSerials.views[index]}
                                    quantity={item.quantity}
                                    canWrite={lineSerials.canWrite}
                                    onAdd={(raw, sure) => lineSerials.add(item, raw, sure)}
                                    onDrop={(serial) => lineSerials.drop(item, serial)}
                                />
                            )}
                        </div>
                        {isEditing && (
                            <div className={cn("flex shrink-0 items-center rounded-xl border border-[var(--ow-line)] max-md:h-12 max-md:rounded-[16px]", dense ? "h-8" : "h-9")}>
                                <button
                                    type="button"
                                    onClick={() => handleUpdateItemQuantity(index, item.quantity - 1)}
                                    disabled={item.quantity <= 1}
                                    className={cn("flex h-full items-center justify-center rounded-s-xl text-foreground hover:bg-[var(--background)] disabled:opacity-35 max-md:w-12 max-md:[&_svg]:h-5 max-md:[&_svg]:w-5", dense ? "w-8" : "w-9")}
                                    aria-label={t("orderWindow.items.less")}
                                >
                                    <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className={cn("text-center text-sm font-bold tabular-nums text-foreground max-md:text-[18px]", amount.isAmount(item) ? "min-w-[4.5rem] px-1 whitespace-nowrap" : "w-7")}>{amount.stepper(item)}</span>
                                <button
                                    type="button"
                                    onClick={() => handleUpdateItemQuantity(index, item.quantity + 1)}
                                    className={cn("flex h-full items-center justify-center rounded-e-xl text-foreground hover:bg-[var(--background)] max-md:w-12 max-md:[&_svg]:h-5 max-md:[&_svg]:w-5", dense ? "w-8" : "w-9")}
                                    aria-label={t("orderWindow.items.more")}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        )}
                        <span className={cn("shrink-0 text-end font-bold tabular-nums text-foreground max-md:w-auto max-md:flex-1 max-md:text-[17px]", dense ? "text-[13.5px]" : "text-[15px]", isEditing && (dense ? "w-[92px]" : "w-[104px]"))}>
                            {formatIQD(item.price * item.quantity)}
                        </span>
                        {isEditing && (
                            <button
                                type="button"
                                onClick={() => handleRemoveItem(index)}
                                className={cn("flex shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400 max-md:h-12 max-md:w-12 max-md:rounded-[16px] max-md:[&_svg]:h-5 max-md:[&_svg]:w-5", dense ? "h-8 w-8" : "h-9 w-9")}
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
                    {/* The shop's usual few products in one press; the button above opens the whole list. */}
                    <QuickAddRow
                        items={items}
                        onAdd={handleProductSelect}
                        onQuantity={handleUpdateItemQuantity}
                        onBrowse={handleAddItem}
                        className="border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-[18px] py-2.5"
                    />
                    {!isAfterSale && (
                        <div className="border-t border-[var(--card-border)] px-[18px] py-2.5">
                            <OrderWindowDiscount
                                subtotal={editedSubtotal}
                                delivery={delivery}
                                discount={editedDiscount}
                                rule={discountRule ?? inferDiscountRule(editedDiscount, editedSubtotal, delivery)}
                                onRule={applyDiscountRule}
                                floorRoom={floorRoom(items, floors, editedDiscount)}
                            />
                        </div>
                    )}
                    <div className="border-t border-[var(--card-border)] px-[18px] py-2.5">
                        <OrderWindowPayment
                            status={paymentStatus}
                            codAmount={codAmount}
                            isGift={isGift}
                            onStatus={(status) => updateFormData("payment_status", status)}
                            onGift={(gift) => updateFormData("is_gift", gift)}
                        />
                    </div>
                    {isAfterSale ? (
                        <div className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-[18px] py-2.5" data-order-window-total="" data-after-sale-amount-row="">
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="text-[15px] font-bold text-foreground">
                                    {t(order.is_return ? "afterSaleAmount.refundTitle" : "afterSaleAmount.replaceTitle")}
                                </span>
                                <bdi dir={dir} className="text-left text-xs text-muted max-md:text-start max-md:text-[14px]">
                                    {order.is_return
                                        ? refundFeeKept > 0
                                            ? t("afterSaleAmount.refundSub", { fee: formatIQD(refundFeeKept) })
                                            : t("afterSaleAmount.refundSubNoFee")
                                        : t("afterSaleAmount.replaceSub")}
                                </bdi>
                            </div>
                            {afterSaleBounds ? (
                                <AfterSaleAmount
                                    tone={order.is_return ? "refund" : "replacement"}
                                    signed={!order.is_return}
                                    value={afterSaleBounds.value}
                                    min={afterSaleBounds.min}
                                    max={afterSaleBounds.max}
                                    onChange={(amount) => updateFormData("price", afterSaleBounds.priceFor(amount))}
                                />
                            ) : (
                                <span className="h-11 w-[170px] animate-pulse rounded-xl bg-[var(--background)]" aria-hidden="true" />
                            )}
                        </div>
                    ) : (
                        <div className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-[18px] py-2.5" data-order-window-total="">
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="text-[15px] font-bold text-foreground">{t("orderDetail.grandTotal")}</span>
                                <bdi dir={dir} className="text-left text-xs tabular-nums text-muted max-md:text-start max-md:text-[14px]">
                                    {[
                                        `${t("orderWindow.items.subtotal")} ${formatIQD(editedSubtotal)}`,
                                        editedDiscount > 0 && `${t("orderWindow.items.discount")} ${formatIQDChange(-editedDiscount)}`,
                                        editedCredit > 0 && `${t("credit.title")} ${formatIQDChange(-editedCredit)}`,
                                        delivery > 0 && `${t("orderDetail.deliveryFee")} ${formatIQD(delivery)}`,
                                    ].filter(Boolean).join(" · ")}
                                </bdi>
                            </div>
                            <OrderWindowTotal total={editedPrice + delivery} onTotal={(wanted) => setOrderTotal(wanted, delivery)} />
                        </div>
                    )}
                </>
            ) : (
                <>
                    {(receipt.discount > 0 || refundFeeKept > 0 || (!order.is_return && receipt.delivery > 0)) && (
                        <div className="border-t border-[var(--card-border)] py-2">
                            {receipt.discount > 0 && !order.is_return && (
                                <div className={row}>
                                    <span className="text-muted">{t("orderWindow.items.subtotal")}</span>
                                    <span className="font-semibold tabular-nums text-foreground">{formatIQD(receipt.subtotal)}</span>
                                </div>
                            )}
                            {shopDiscount > 0 && (
                                <div className={row} data-discount-row>
                                    <span className="flex items-center gap-2 text-muted">
                                        {t("orderWindow.items.discount")}
                                        {/* What kind of discount it is: information, so a tinted pill with no border. */}
                                        <span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground/75">
                                            {savedDiscountIsRoundOff ? t("orderWindow.discount.rounded") : `${discountShare(shopDiscount, receipt.subtotal)}%`}
                                        </span>
                                    </span>
                                    <span className="font-bold tabular-nums text-red-700 dark:text-red-300">{formatIQDChange(-shopDiscount)}</span>
                                </div>
                            )}
                            {credit > 0 && (
                                <div className={row} data-credit-row>
                                    <span className="text-muted">{t("credit.title")}</span>
                                    <span className="font-bold tabular-nums text-red-700 dark:text-red-300">{formatIQDChange(-credit)}</span>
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
                    <div className="border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-[18px] py-3.5" data-order-window-total="">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 flex-col gap-1">
                                <span className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-[15px] font-bold text-foreground">{t("orderDetail.grandTotal")}</span>
                                    <GiftChip isGift={order.is_gift} />
                                </span>
                                {/* How it is paid, as what the courier does at the door. A refund's banner says its own. */}
                                {!order.is_return && (
                                    <span
                                        data-payment-line={isPrepaid(order.payment_status) ? "prepaid" : "cod"}
                                        className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-semibold", receipt.collect > 0 ? "text-green-700 dark:text-green-400" : "text-muted")}
                                    >
                                        <Banknote className="h-[15px] w-[15px] shrink-0" />
                                        <bdi dir={dir}>{paymentLine(t, isPrepaid(order.payment_status), receipt.collect)}</bdi>
                                    </span>
                                )}
                            </div>
                            <span className="shrink-0 text-[28px] font-extrabold tracking-tight tabular-nums text-foreground">
                                {/* 0 − payout, not −payout: a payout of 0 would print as "-IQD 0". */}
                                {formatIQD(order.is_return ? 0 - computeRefundPayout(order) : receipt.total)}
                            </span>
                        </div>
                        <CreditWaitingLine order={order} credit={credit} />
                        {refundFeeOver > 0 && (
                            <p className="mt-1 text-xs text-muted" data-refund-fee-over>
                                <bdi dir={dir}>{t("orderDetail.returnFeeOver", { amount: formatIQD(refundFeeOver) })}</bdi>
                            </p>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
