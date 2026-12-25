"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLineAmount } from "@/hooks/use-line-amount";
import { CodRiskChip } from "@/components/orders/cod-risk-chip";
import { Fragment, type CSSProperties } from "react";
import { GeminiBadge } from "@/components/orders/gemini-badge";
import { cn } from "@/lib/utils";
import { Package, AlertTriangle, Boxes, Gift, Sparkles, StickyNote } from "lucide-react";
import type { OrderCardModel } from "./use-order-card-model";
import { CustomerReplyFlag } from "./customer-reply-flag";
import { WhatsAppUnsentFlag } from "./whatsapp-unsent-flag";
import { boxSummary } from "@scheniders/shared";
import { foldOrderLines, foldedSizesText, totalPieces } from "@/lib/orders/fold-lines";
import { BIG_ORDER_PIECES } from "@/lib/orders/big-order";
import { CardProductsPeek } from "./card-products-peek";
import { useShortLines } from "@/hooks/use-short-lines";
import { useProductPhotos } from "@/hooks/use-product-photos";
import { linePhoto, type PhotoLine } from "@/lib/orders/line-photo";
import { stockLineKey } from "@/lib/orders/short-lines";

/**
 * The products line of the full card: photo (or the fanned stack of a
 * multi-item order), the product capsule, and the flags that must sit next to
 * the products (review, delivery attention, COD risk). Shared by the classic
 * card and the new one; the new card shows the close reason in the status chip
 * and the unsent-WhatsApp flag under the address, so it switches those off here.
 */
/**
 * `oneLine` (the new card, Ali: never two rows): the products stay on one line
 * whatever their names, a quiet «+» between them, at most two shown with a
 * «+N» for the rest, names cut short with the full one on hover.
 */
export function CardProducts({ m, showReason = true, showUnsent = true, showPieces = true, oneLine = false, duplicateShown = false }: { m: OrderCardModel; showReason?: boolean; showUnsent?: boolean; showPieces?: boolean; oneLine?: boolean; duplicateShown?: boolean }) {
    const { failedImageUrls, compact, confirmByHand, hasDuplicates, isNew, isVerifiedCustomer, items: lines, markImageFailed, order, orderReasonInfo, riskLevel, t } = m;
    // Many-item board (16 Dec): sizes of one product fold into one chip
    // («تيشيرت ×3 · M L XL»), and every count on the card is pieces, not lines.
    const pieces = totalPieces(lines);
    const amount = useLineAmount();
    // The one short line of a many-line order says so on its own chip (idea 8).
    const { short } = useShortLines(order.status, lines);
    const items = foldOrderLines(lines).map((entry) => ({
        ...(entry.lines.length > 1
            ? { ...entry.lines[0], quantity: entry.quantity, variant_name: foldedSizesText(entry.sizes), is_offer: entry.lines.some((line) => line.is_offer) }
            : entry.lines[0]),
        is_short: entry.lines.some((line) => short.has(stockLineKey(line))),
    }));
    // A line saved without a photo borrows its product's (lib/orders/line-photo).
    const photos = useProductPhotos(compact === 0 && lines.some((line) => !linePhoto(line, undefined, failedImageUrls)));
    const photoOf = (line: PhotoLine) => linePhoto(line, photos, failedImageUrls);
    const thumbnailUrl = items[0] ? photoOf(items[0]) : null;
    // The last of the stack lies on top: a line with no photo goes to the back, so the card never shows an empty box over a photo.
    const stack = items.slice(0, 3).sort((a, b) => Number(photoOf(a) !== null) - Number(photoOf(b) !== null));
    const attention = order.needs_attention ? (order.attention_reasons ?? []) : [];
    const openStatus = ['new', 'contacted', 'confirmed'].includes(order.status);
    // A partial delivery on an order of two pieces or more opens the split as «شنو استلم الزبون؟».
    const partialAtDoor = attention.includes('delivery_partial_delivery') && totalPieces(lines) > 1 && !order.is_return && !order.is_replacement;
    // Many-item board, idea 4: an open order of BIG_ORDER_PIECES+ pieces says so,
    // so it gets a call and a careful pack before it ships.
    const big = openStatus && !order.is_return && !order.is_replacement && pieces >= BIG_ORDER_PIECES;
    const riskReview = (riskLevel === 'high' || riskLevel === 'blocked') && openStatus;
    // One line (new card): the flags keep their words on one line and never shrink
    // (the product names give way), and say nothing twice: the duplicate banner
    // above the card already says «طلب مكرر», and one «يحتاج مراجعة» is enough.
    const duplicateReview = hasDuplicates && !isVerifiedCustomer && openStatus && !(oneLine && (duplicateShown || riskReview));
    const flag = (tone: string) => cn(
        oneLine
            ? "inline-flex h-6 flex-shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[11px] font-bold"
            : "inline-flex h-7 items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm font-bold border",
        tone,
    );
    return (
        <>
                    <div data-card-area="product" className="flex items-center gap-3">
                {/* Product Thumbnail - hidden in semi-compact */}
                {compact === 0 && items.length > 1 && (
                    <div className="relative h-12 w-14 flex-shrink-0" data-multi-item-stack="true">
                        {stack.map((item, idx, shown) => {
                            const url = photoOf(item);
                            const behind = shown.length - 1 - idx;
                            return (
                                <div
                                    key={idx}
                                    className="absolute h-11 w-11 overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--background)] shadow-sm dark:border-white/10"
                                    style={{ left: idx * 6, top: behind === 0 ? 0 : 5, zIndex: idx + 1, transform: behind === 0 ? undefined : `rotate(${-8 * behind}deg)` }}
                                >
                                    {url ? (
                                        <ThumbImg size={44} src={url} alt={item.name} onError={() => markImageFailed(url)} className="h-full w-full object-cover" />
                                    ) : (
                                        <div className="flex h-full w-full items-center justify-center"><Package className="h-4 w-4 text-muted dark:text-white/40" /></div>
                                    )}
                                </div>
                            );
                        })}
                        <span className="absolute -bottom-1 right-0 z-10 rounded-full bg-foreground px-1.5 text-[11px] font-extrabold leading-4 text-background" data-testid="order-pieces-badge" title={t("manyItems.peek.pieces", { count: pieces })}>{pieces}</span>
                    </div>
                )}
                {compact === 0 && items.length <= 1 && (
                    <div className="relative flex-shrink-0">
                    {thumbnailUrl ? (
                    <ThumbImg
                        size={48}
                        src={thumbnailUrl}
                        alt={items[0].name}
                        onError={() => markImageFailed(thumbnailUrl)}
                        className="w-12 h-12 rounded-xl object-cover border border-[var(--card-border)] flex-shrink-0 dark:border-white/10 dark:shadow-[0_0_10px_rgba(255,255,255,0.05)]"
                    />
                ) : (
                    <div className={cn(
                        "w-12 h-12 rounded-xl border flex items-center justify-center flex-shrink-0 dark:shadow-[0_0_10px_rgba(255,255,255,0.05)]",
                        isNew
                            ? "bg-orange-50 border-orange-200 dark:bg-orange-500/10 dark:border-orange-500/20"
                            : "bg-[var(--background)] border-[var(--card-border)] dark:bg-[#1E1E1E] dark:border-white/10"
                    )}>
                        <Package className={cn("w-5 h-5", isNew ? "text-orange-600 dark:text-orange-400" : "text-muted dark:text-white/40")} />
                    </div>
                    )}
                    {pieces > 1 && (
                        <span className="absolute -bottom-1 -right-1 z-10 rounded-full bg-foreground px-1.5 text-[11px] font-extrabold leading-4 text-background" data-testid="order-pieces-badge" title={t("manyItems.peek.pieces", { count: pieces })}>{pieces}</span>
                    )}
                    </div>
                )}

                {/* Product Names */}
                <div className="flex-1 min-w-0">
                    {items.length > 0 ? (
                        <div className={cn("flex gap-2", oneLine ? "min-w-0 flex-nowrap" : "flex-wrap")}>
                            <div
                                className={cn(
                                    "contents",
                                    items.length > 1 && "!flex items-center rounded-2xl border border-amber-200 bg-amber-50 p-1 dark:border-amber-500/20 dark:bg-amber-500/10",
                                    items.length > 1 && (oneLine ? "min-w-0 flex-nowrap overflow-hidden" : "flex-wrap gap-y-1"),
                                )}
                                data-multi-item={items.length > 1 ? "true" : undefined}
                            >
                            {(oneLine && items.length > 2 ? items.slice(0, 2) : items).map((item, idx) => {
                                // Only color quantity badge if > 1
                                const quantityColor = item.quantity === 1
                                    ? 'bg-[var(--background)] text-muted border-[var(--card-border)]'
                                    : item.quantity === 2
                                        ? 'bg-orange-100 text-orange-700 border-orange-300'
                                        : 'bg-rose-100 text-rose-700 border-rose-300';

                                return (
                                    <Fragment key={idx}>
                                    {idx > 0 && (oneLine ? (
                                        <span aria-hidden="true" className="mx-1 flex-shrink-0 text-[13px] font-semibold leading-none text-amber-500/70 dark:text-amber-400/75">+</span>
                                    ) : (
                                        <span aria-hidden="true" className="mx-1 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-amber-400 text-xs font-extrabold text-white dark:text-black">+</span>
                                    ))}
                                    <span
                                        className={cn(
                                            "inline-flex items-center py-1 rounded-lg text-sm font-medium text-foreground",
                                            oneLine ? "min-w-0 gap-1 overflow-hidden px-2" : "gap-1.5 px-2.5",
                                            items.length > 1
                                                ? "bg-white/80 dark:bg-white/5"
                                                : "bg-[var(--background)] border-l-[3px] dark:bg-gradient-to-r dark:from-white/5 dark:to-transparent"
                                        )}
                                        data-product-line={items.length > 1 ? undefined : ""}
                                        // --product-hue lets the dark theme re-tone the product's own colour to the shared lightness step.
                                        style={items.length > 1 ? undefined : ({ borderLeftColor: item.tag_color || '#22c55e', "--product-hue": item.tag_color || '#22c55e' } as CSSProperties)}
                                        title={oneLine ? item.name : undefined}
                                        data-short-line={item.is_short ? "" : undefined}
                                    >
                                        {oneLine ? <span className="min-w-[1.25rem] max-w-[9rem] truncate">{item.name}</span> : item.name}
                                        {/* The product that came from an offer carries the offer's mark itself
                                            (the separate «عرض» chip did not fit beside two products). */}
                                        {oneLine && item.is_offer && (
                                            <span
                                                title={t("orders.offer.chipTip")}
                                                aria-label={t("orders.offer.chip")}
                                                data-testid="order-offer-mark"
                                                className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-[#121212] text-[#EFFF00] dark:bg-[#EFFF00]/15"
                                            >
                                                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                                            </span>
                                        )}
                                        {/* The one-line card has no room for it: the «+N» list and the order window show the note. */}
                                        {item.note && !oneLine && (
                                            <span className="flex-shrink-0 text-amber-700 dark:text-amber-300" title={item.note} data-testid="order-line-note">
                                                <StickyNote className="h-3.5 w-3.5" aria-label={item.note} />
                                            </span>
                                        )}
                                        {item.is_short && (
                                            <span className="flex-shrink-0 rounded-[5px] bg-red-600 px-1 text-[10.5px] font-extrabold leading-4 text-white dark:bg-red-700" data-testid="order-line-short" title={t("manyItems.short.tip")}>
                                                {t("manyItems.short.card")}
                                            </span>
                                        )}
                                        {item.variant_name?.trim() && (
                                            <span className={cn("whitespace-nowrap text-xs font-semibold text-[var(--foreground-muted)]", oneLine ? "min-w-[1.5rem] truncate" : "flex-shrink-0")} title={oneLine ? item.variant_name.trim() : undefined} data-testid="order-line-variant">
                                                {item.variant_name.trim()}
                                            </span>
                                        )}
                                        {Array.isArray(item.box_pieces) && item.box_pieces.length > 0 && (
                                            <span className="text-xs font-semibold text-[var(--foreground-muted)]" data-testid="order-line-box">
                                                {boxSummary(item.box_pieces)}
                                            </span>
                                        )}
                                        {item.gift_wrap && (
                                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground-muted)]" data-testid="order-line-wrap">
                                                <Gift className="w-3 h-3" aria-hidden="true" />
                                                {t("orders.card.giftWrap")}
                                            </span>
                                        )}
                                        <span className={`flex-shrink-0 px-1.5 py-0.5 rounded-md text-xs font-bold border ${quantityColor}`}>
                                            {amount.qty(item)}
                                        </span>
                                        {item.is_ai_extracted && <GeminiBadge />}
                                        {(item as { is_open_box?: boolean }).is_open_box && (
                                            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-700 border border-amber-300 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20">
                                                {t("orders.card.openBox")}
                                            </span>
                                        )}
                                        {/* Reason Tag - shows for return, rejected, cancelled orders */}
                                        {showReason && orderReasonInfo?.reason && idx === 0 && (
                                            <span className={cn(
                                                "px-2 py-0.5 rounded-full text-[11px] font-bold border",
                                                ['return', 'rejected', 'cancelled'].includes(orderReasonInfo.type || '') && "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20",
                                                orderReasonInfo.type === 'no_response' && "bg-orange-50 text-orange-600 border-orange-200 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20",
                                                !['return', 'rejected', 'cancelled', 'no_response'].includes(orderReasonInfo.type || '') && "bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-500/10 dark:text-gray-400 dark:border-gray-500/20"
                                            )}>
                                                {orderReasonInfo.reason}
                                            </span>
                                        )}
                                    </span>
                                    </Fragment>
                                );
                            })}
                            {oneLine && items.length > 2 && (
                                <CardProductsPeek
                                    lines={lines}
                                    photoOf={photoOf}
                                    onPhotoFailed={markImageFailed}
                                    hidden={items.length - 2}
                                    offerMark={items.slice(2).some((item) => item.is_offer) ? <Sparkles className="ms-1 inline h-3 w-3" aria-label={t("orders.offer.chip")} /> : undefined}
                                />
                            )}
                            {showPieces && items.length > 1 && (
                                <span className="px-2 text-xs font-extrabold text-amber-700 dark:text-amber-400">
                                    {t("orders.card.totalPieces", { count: pieces })}
                                </span>
                            )}
                            </div>
                            {big && (
                                <span data-testid="big-order-mark" title={t("manyItems.big.tip", { count: BIG_ORDER_PIECES })} className={flag("bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/25")}>
                                    <Boxes className={oneLine ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />
                                    {t("manyItems.big.mark")}
                                </span>
                            )}
                            {/* Review Required Tag - Next to items */}
                            {riskReview && (
                                <span className={flag("bg-red-100 text-red-700 animate-pulse border-red-200 dark:bg-red-500/10 dark:text-rose-400 dark:border-red-500/20")}>
                                    {t("orders.ui.reviewRequired")}
                                </span>
                            )}
                            {/* Review Duplicate Order Tag - Next to items */}
                            {duplicateReview && (
                                <span className={flag("bg-orange-100 text-orange-700 animate-pulse border-orange-200 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20")}>
                                    {t("orders.ui.reviewRequired")}
                                </span>
                            )}
                            {/* Delivery Attention Flag - prominent, next to items like Review Required */}
                            {/* Partial delivery (many-item board, idea 14): one press opens «شنو استلم الزبون؟» */}
                            {partialAtDoor && m.onSplit && (
                                <button
                                    type="button"
                                    data-testid="order-partial-door"
                                    title={t("manyItems.door.open")}
                                    onClick={(e) => { e.stopPropagation(); m.onSplit?.(order); }}
                                    className={flag("bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30")}
                                >
                                    <AlertTriangle className={oneLine ? "w-3 h-3" : "w-3.5 h-3.5"} />
                                    {t("orders.card.attn.delivery_partial_delivery")}
                                </button>
                            )}
                            {attention.some(r => r.startsWith('delivery_') && !(partialAtDoor && m.onSplit && r === 'delivery_partial_delivery')) && (
                                <span className={flag("bg-amber-100 text-amber-700 animate-pulse border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20")}>
                                    <AlertTriangle className={oneLine ? "w-3 h-3" : "w-3.5 h-3.5"} />
                                    {attention.includes('delivery_prime_cancel_by_hand') ? t("orders.card.attn.delivery_prime_cancel_by_hand") :
                                        attention.includes('delivery_prime_edit_refused') ? t("orders.card.attn.delivery_prime_edit_refused") :
                                    attention.includes('delivery_price_changed') ? t("orders.card.attn.delivery_price_changed") :
                                        attention.includes('delivery_force_delivered') ? t("orders.card.attn.delivery_force_delivered") :
                                            attention.includes('delivery_amount_mismatch') ? t("orders.card.attn.delivery_amount_mismatch") :
                                                attention.includes('delivery_phone_mismatch') ? t("orders.card.attn.delivery_phone_mismatch") :
                                                    attention.includes('delivery_already_delivered') ? t("orders.card.attn.delivery_already_delivered") :
                                                        attention.includes('delivery_wrong_status') ? t("orders.card.attn.delivery_wrong_status") :
                                                            attention.includes('delivery_partial_delivery') ? t("orders.card.attn.delivery_partial_delivery") :
                                                                attention.includes('delivery_courier_cancelled') ? t("orders.card.attn.delivery_courier_cancelled") :
                                                                    attention.includes('delivery_returning') ? t("orders.card.attn.delivery_returning") :
                                                                        attention.includes('delivery_attempt_failed') ? t("orders.card.attn.delivery_attempt_failed") :
                                                                        t("orders.card.attn.deliveryReview")}
                                </span>
                            )}
                            {/* COD risk signals stamped by the storefront at checkout (cod_risk_signals) */}
                            <CodRiskChip
                                variant={oneLine ? "compact" : "card"}
                                skip={oneLine ? (duplicateShown ? ["duplicate_order", "address_incomplete"] : ["address_incomplete"]) : undefined}
                                needsAttention={order.needs_attention}
                                attentionReasons={order.attention_reasons}
                            />
                            {/* The automatic WhatsApp did not go out: why, and confirm by hand */}
                            {showUnsent && <CustomerReplyFlag order={order} t={t} />}
                            {showUnsent && <WhatsAppUnsentFlag order={order} t={t} onConfirmByHand={confirmByHand} />}
                        </div>
                    ) : (
                        <span className="text-sm text-muted">{t("orders.card.noProducts")}</span>
                    )}
                </div>
            </div>
        </>
    );
}
