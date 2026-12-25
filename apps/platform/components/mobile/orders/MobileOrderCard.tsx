"use client";

import { ChevronDown, Package, Phone } from "lucide-react";
import { memo, type ReactNode } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { ChannelGlyph, CHANNEL_GLYPH_COLOR } from "@/components/orders/ad-channel-badge";
import { NeedsYouRing } from "@/components/orders/card/needs-you-ring";
import { ShopperBand } from "@/components/orders/card/shopper-band";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import { useLinePhoto } from "@/hooks/use-product-photos";
import { useStatusLabel } from "@/hooks/use-status-label";
import { guideConfirmTarget } from "@/lib/merchant-guide/first-order";
import { getDisplayOrderId, getItemsDisplay, getOrderAge, getStatusBadgeStyle } from "@/lib/order-format-utils";
import { orderListTotal } from "@/lib/order-money";
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { validatePhoneDetailed } from "@/lib/order-utils";
import { orderItemLabel } from "@/lib/orders/item-label";
import type { PhotoLine } from "@/lib/orders/line-photo";
import { phoneMarks, type PhoneMarkFacts } from "@/lib/orders/phone-marks";
import { shortPlace } from "@/lib/orders/short-place";
import { cn, formatIQD } from "@/lib/utils";
import type { Order } from "@/types/order";
import { OrderMarks } from "./order-marks";

interface MobileOrderCardProps extends PhoneMarkFacts {
    order: Order;
    onViewDetails: (order: Order) => void;
    /** The status was tapped: every status it can move to. */
    onOpenStatus: (order: Order) => void;
    onOpenTemplatePanel: (order: Order) => void;
}

/** More than this is a story for the open order. */
const MARKS_ON_A_CARD = 3;

const ROUND = "relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full active:scale-95";

/**
 * One order in the phone's list: who and how much, what and since when, where
 * to and its number. Under them where it stands and the two ways to reach the
 * customer; a tap anywhere else opens it. What is special about it gets a
 * mark, so an ordinary order stays short.
 */
export const MobileOrderCard = memo(function MobileOrderCard({ order, onViewDetails, onOpenStatus, onOpenTemplatePanel, ...facts }: MobileOrderCardProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const statusLabel = useStatusLabel();
    const amount = useLineAmount();
    const isReturn = Boolean(order.is_return);
    // It came to nothing: its picture and its money step back.
    const lost = order.status === "cancelled" || order.status === "rejected";
    const [first, ...others] = getItemsDisplay(order.items ?? []);
    const number = getDisplayOrderId(order.order_id);
    // The first of the customer's numbers that can be rung.
    const phone = [order.phone, order.secondary_phone].find((candidate) => candidate && validatePhoneDetailed(candidate).isValid);
    const channel = order.attribution?.channel ?? order.ad_channel;
    const marks = phoneMarks(order, facts, { t, language });
    const nudge = marks.some((mark) => mark.id === "followUp");
    const contacts = order.contact_count ?? 0;

    return (
        <article dir={dir} className="relative flex flex-col gap-3 rounded-[26px] bg-(--card-bg) p-3.5 pb-3 max-[374px]:px-3">
            {order.shopper_request && <NeedsYouRing />}

            <div className="flex items-center gap-3">
                <ItemPhoto line={first} className={lost ? "opacity-60 grayscale" : undefined} />
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-3">
                        <h3 className="flex min-w-0 flex-1">
                            {/* The name opens the order; its ::after makes the whole card its target. */}
                            <button
                                type="button"
                                onClick={() => onViewDetails(order)}
                                aria-haspopup="dialog"
                                dir="auto"
                                className="min-w-0 truncate text-[18px] font-bold leading-6 text-foreground after:absolute after:inset-0 after:rounded-[26px] active:after:bg-foreground/[0.05]"
                            >
                                {order.customer_name}
                            </button>
                        </h3>
                        {order.payment_status === "paid" || order.payment_status === "prepaid" ? (
                            <span className="shrink-0 text-[18px] font-extrabold leading-6 text-emerald-700 dark:text-emerald-400">{t("orders.card.paid")}</span>
                        ) : (
                            <bdi className={cn("shrink-0 text-[18px] font-extrabold leading-6 tabular-nums", lost ? "text-(--foreground-muted)" : isReturn ? "text-red-700 dark:text-red-400" : "text-foreground")}>{formatIQD(orderListTotal(order))}</bdi>
                        )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-3 text-[15px] leading-[22px]">
                        {first ? (
                            <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium text-foreground">
                                <span dir="auto" className="truncate">{orderItemLabel(first)}</span>
                                {(first.quantity > 1 || amount.isAmount(first)) && <Count>{amount.qty(first)}</Count>}
                                {others.length > 0 && <Count>+{others.length}</Count>}
                            </span>
                        ) : (
                            <span className="min-w-0 flex-1 truncate text-(--foreground-muted)">{t("orders.mobile.noItems")}</span>
                        )}
                        <span className="shrink-0 text-[14px] text-(--foreground-muted)">{getOrderAge(order.created_at, language)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-3 text-[14px] leading-[21px] text-(--foreground-muted)">
                        <span className="flex min-w-0 flex-1"><span dir="auto" className="truncate">{shortPlace(order) || t("orderDetail.noAddress")}</span></span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[13px]">
                            {channel && <ChannelGlyph channel={channel} className={cn("h-3.5 w-3.5", CHANNEL_GLYPH_COLOR[channel])} />}
                            <bdi dir="ltr" className="tabular-nums">{order.order_id.startsWith("CHK-") ? `CHK ${number}` : `#${number}`}</bdi>
                        </span>
                    </div>
                </div>
            </div>

            {marks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    <OrderMarks marks={marks} on="card" max={MARKS_ON_A_CARD} />
                </div>
            )}

            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => onOpenStatus(order)}
                    aria-haspopup="dialog"
                    data-testid="phone-card-status"
                    // The setup guide lights this on a practice order still to confirm.
                    data-guide={guideConfirmTarget(order) ? "practice-confirm" : undefined}
                    className={cn(
                        "relative z-10 me-auto inline-flex h-11 min-w-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold active:scale-95",
                        getStatusBadgeStyle(order.status),
                        isReturn && "bg-rose-100 text-rose-800",
                        "border-0 shadow-none ring-0",
                    )}
                >
                    <OrderStatusIcon status={order.status} isReturn={isReturn} className="h-4 w-4" />
                    <span className="truncate">{statusLabel(order.status, isReturn)}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                </button>
                {phone && (
                    <a href={`tel:${phone}`} aria-label={t("phone.orders.call")} className={cn(ROUND, "bg-foreground/[0.07] text-foreground")}>
                        <Phone className="h-5 w-5" aria-hidden="true" />
                    </a>
                )}
                {phone && (
                    <button
                        type="button"
                        onClick={() => onOpenTemplatePanel(order)}
                        aria-label={t("orders.mobile.waFirst")}
                        className={cn(ROUND, "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300", nudge && "ring-2 ring-amber-400 ring-offset-2 ring-offset-(--card-bg)")}
                    >
                        <WhatsAppGlyph className="h-6 w-6" />
                        {/* How many times the shop wrote already. */}
                        {contacts > 0 && <bdi className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-foreground px-1 text-[12px] font-bold leading-none tabular-nums text-background">{contacts}</bdi>}
                    </button>
                )}
            </div>

            {/* What the shopper asked or changed on their own page */}
            <div className="relative z-10 flex flex-col gap-2 empty:hidden">
                <ShopperBand order={order} onOpen={() => onViewDetails(order)} />
            </div>
        </article>
    );
});

function Count({ children }: { children: ReactNode }) {
    return <bdi className="shrink-0 rounded-full bg-foreground/[0.08] px-2 text-[13px] font-bold leading-[21px] tabular-nums text-foreground">{children}</bdi>;
}

function ItemPhoto({ line, className }: { line: PhotoLine | undefined; className?: string }) {
    const photo = useLinePhoto(line);
    return (
        <span className={cn("grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[18px] bg-foreground/[0.06] text-(--foreground-muted) max-[374px]:w-14", className)}>
            {photo.src ? (
                <ThumbImg size={64} src={photo.src} alt="" loading="lazy" decoding="async" onError={photo.onError} className="h-full w-full object-cover" />
            ) : (
                <Package className="h-6 w-6" aria-hidden="true" />
            )}
        </span>
    );
}
