"use client";

import { ChevronDown, Package, Phone } from "lucide-react";
import { memo } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { ChannelGlyph } from "@/components/orders/ad-channel-badge";
import { NeedsYouRing } from "@/components/orders/card/needs-you-ring";
import { OwnTestBand } from "@/components/orders/card/own-test-band";
import { ShopperBand } from "@/components/orders/card/shopper-band";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLinePhoto } from "@/hooks/use-product-photos";
import { guideConfirmTarget } from "@/lib/merchant-guide/first-order";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import type { PhotoLine } from "@/lib/orders/line-photo";
import { ORDER_PHOTO_PX, phoneCard } from "@/lib/orders/phone-card";
import type { PhoneMarkFacts } from "@/lib/orders/phone-marks";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { ORDER_CARD, OrderCardFrame, OrderCardMarks } from "./order-card-frame";
import { OrderMarks } from "./order-marks";

interface MobileOrderCardProps extends PhoneMarkFacts {
    order: Order;
    onViewDetails: (order: Order) => void;
    /** The status was tapped: every status it can move to. */
    onOpenStatus: (order: Order) => void;
    onOpenTemplatePanel: (order: Order) => void;
}

/**
 * One order in the phone's list. Its status, a call and WhatsApp have their own
 * buttons; a tap anywhere else opens it. What is special about it gets a mark,
 * so an ordinary order stays short.
 */
export const MobileOrderCard = memo(function MobileOrderCard({ order, onViewDetails, onOpenStatus, onOpenTemplatePanel, ...facts }: MobileOrderCardProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const card = phoneCard(order, facts, { t, language });
    const { line, phone } = card;

    return (
        <OrderCardFrame
            dir={dir}
            photo={<ItemPhoto line={line} className={card.lost ? "opacity-60 grayscale" : undefined} />}
            name={(
                // The name opens the order; its ::after makes the whole card its target.
                <button
                    type="button"
                    onClick={() => onViewDetails(order)}
                    aria-haspopup="dialog"
                    dir="auto"
                    className={cn(ORDER_CARD.name, "after:absolute after:inset-0 after:rounded-[26px] active:after:bg-foreground/[0.05]")}
                >
                    {card.name}
                </button>
            )}
            amount={<bdi className={cn(ORDER_CARD.amount, card.amountColour)}>{card.amount}</bdi>}
            product={(
                <>
                    <span dir="auto" className={cn(ORDER_CARD.product, !line && "font-normal text-(--foreground-muted)")}>{card.product}</span>
                    {card.quantity && <bdi className={ORDER_CARD.chip}>{card.quantity}</bdi>}
                    {card.others && <bdi className={ORDER_CARD.chip}>{card.others}</bdi>}
                </>
            )}
            age={card.age}
            place={<span dir="auto" className={ORDER_CARD.place}>{card.place}</span>}
            number={(
                <>
                    {card.channel && <ChannelGlyph channel={card.channel} className={cn("h-3.5 w-3.5", card.channelColour)} />}
                    <bdi dir="ltr" className={ORDER_CARD.number}>{card.number}</bdi>
                </>
            )}
            marks={card.marks.length > 0 && <OrderCardMarks><OrderMarks marks={card.marks} on="card" more={card.moreMarks} /></OrderCardMarks>}
            actions={(
                <>
                    <button
                        type="button"
                        onClick={() => onOpenStatus(order)}
                        aria-haspopup="dialog"
                        data-testid="phone-card-status"
                        // The setup guide lights this on a practice order still to confirm.
                        data-guide={guideConfirmTarget(order) ? "practice-confirm" : undefined}
                        className={cn(ORDER_CARD.status, card.statusColour)}
                    >
                        <OrderStatusIcon status={order.status} isReturn={card.isReturn} className="h-4 w-4" />
                        <span className="truncate">{card.status}</span>
                        <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                    </button>
                    {phone && (
                        <a href={`tel:${phone}`} aria-label={t("phone.orders.call")} className={ORDER_CARD.call}>
                            <Phone className="h-5 w-5" aria-hidden="true" />
                        </a>
                    )}
                    {phone && (
                        <button
                            type="button"
                            onClick={() => onOpenTemplatePanel(order)}
                            aria-label={t("orders.mobile.waFirst")}
                            className={cn(ORDER_CARD.whatsapp, card.nudge && "ring-2 ring-amber-400 ring-offset-2 ring-offset-(--card-bg)")}
                        >
                            <WhatsAppGlyph className="h-6 w-6" />
                            {card.contacts && <bdi className={ORDER_CARD.contacts}>{card.contacts}</bdi>}
                        </button>
                    )}
                </>
            )}
        >
            {order.shopper_request && <NeedsYouRing />}
            {/* The owner's own test, and what the shopper asked or changed on their own page */}
            <div className="relative z-10 flex flex-col gap-2 empty:hidden">
                <OwnTestBand order={order} />
                <ShopperBand order={order} onOpen={() => onViewDetails(order)} />
            </div>
        </OrderCardFrame>
    );
});

function ItemPhoto({ line, className }: { line: PhotoLine | undefined; className?: string }) {
    const photo = useLinePhoto(line);
    return (
        <span className={cn(ORDER_CARD.photo, className)}>
            {photo.src ? (
                <ThumbImg size={ORDER_PHOTO_PX} src={photo.src} alt="" loading="lazy" decoding="async" onError={photo.onError} className="h-full w-full object-cover" />
            ) : (
                <Package className="h-6 w-6" aria-hidden="true" />
            )}
        </span>
    );
}
