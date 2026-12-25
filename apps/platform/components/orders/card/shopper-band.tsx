"use client";

import { useState } from "react";
import { CircleCheck, Clock, MapPin, MessageCircleReply, Package, PencilLine, Phone, X, type LucideIcon } from "lucide-react";
import { useCardShopperRequests } from "@/hooks/use-shopper-request-board";
import { useShopperRequests, type ShopperRequestRow } from "@/hooks/use-shopper-requests";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { getOrderAge } from "@/lib/order-format-utils";
import { SHOPPER_REQUEST_ICON } from "@/lib/orders/shopper-request-icon";
import { PERMISSIONS } from "@/lib/permissions";
import type { Order } from "@/types/order";
import { ShopperRequestWords } from "../shopper-request-words";
import { ShopperTellButton } from "../shopper-tell-button";
import { ShopperNote, ShopperTile } from "../shopper-tile";
import { CardShopperAnswer, loadShopperRequestAnswer } from "./card-parts";

/** The shopper's own changes matter until the parcel is on its way. */
const BEFORE_THE_ROAD: ReadonlySet<string> = new Set(["new", "contacted", "no_response", "confirmed"]);

type RequestKind = NonNullable<Order["shopper_request"]>;
type EditedPart = NonNullable<Order["shopper_edited"]>[number];

const PART_ICON: Record<EditedPart, LucideIcon> = { phone: Phone, address: MapPin, items: Package };

interface ShopperBandProps {
    order: Order;
    /** Cancelling needs its reason dialog, which the card owns. */
    onCancel?: () => void;
    /** Phones: answer in the order window instead of under the card. */
    onOpen?: () => void;
}

/**
 * What the shopper did on their order page, in words, under the order card:
 * what they wait to hear about (with the answer right here), what the shop
 * agreed to while the parcel is on the road, and what they changed themselves.
 */
export function ShopperBand({ order, onCancel, onOpen }: ShopperBandProps) {
    // Kept here, so the answer stays open for the WhatsApp step after the order
    // itself no longer waits for anything.
    const [answering, setAnswering] = useState<RequestKind | null>(null);
    const edited = BEFORE_THE_ROAD.has(order.status) ? (order.shopper_edited ?? []) : [];
    return (
        <>
            {edited.length > 0 && <EditedTile parts={edited} />}
            {/* Only these can have a request to show, so other pages of orders read nothing. */}
            {answering ? (
                <AnsweringTile order={order} kind={answering} onCancel={onCancel} onClose={() => setAnswering(null)} />
            ) : order.shopper_request ? (
                <WaitingTile order={order} kind={order.shopper_request} onAnswer={onOpen ?? (() => setAnswering(order.shopper_request ?? null))} />
            ) : (
                order.status === "in_transit" && <AgreedTile order={order} />
            )}
        </>
    );
}

function EditedTile({ parts }: { parts: readonly EditedPart[] }) {
    const { t } = useLanguage();
    return (
        <div data-shopper-band="edited">
            <ShopperNote
                tone="edited"
                icon={PencilLine}
                title={t("orders.shopperBand.edited")}
                words={parts.map((part) => {
                    const Icon = PART_ICON[part];
                    return (
                        <span key={part} className="inline-flex h-6 items-center gap-1 rounded-lg bg-[var(--card-bg)] px-2 text-xs font-semibold text-foreground ring-1 ring-black/[0.06] dark:ring-white/10">
                            <Icon className="h-3 w-3 text-muted" aria-hidden="true" />
                            {t(`orders.shopperBand.part.${part}`)}
                        </span>
                    );
                })}
            />
        </div>
    );
}

/** On the road the last answer about the delivery still tells people what to do. */
function AgreedTile({ order }: { order: Order }) {
    const { t } = useLanguage();
    const agreed = useCardShopperRequests(order).find((r) => r.kind === "not_home" && r.status === "done");
    if (!agreed) return null;
    return (
        <div data-shopper-band="agreed">
            <ShopperNote tone="agreed" icon={CircleCheck} title={t("orders.shopperBand.agreed")} words={<ShopperRequestWords request={agreed} />} />
        </div>
    );
}

/** The one of this kind that waits longest, the same pick as the order's own mark. */
const longestWaiting = (rows: readonly ShopperRequestRow[], kind: RequestKind) => rows.findLast((r) => r.status === "open" && r.kind === kind);

function WaitingTile({ order, kind, onAnswer }: { order: Order; kind: RequestKind; onAnswer: () => void }) {
    const { t, language } = useLanguage();
    const { can } = usePermission();
    // Only a shop with someone waiting downloads what answers them.
    useWarmWhenQuiet(loadShopperRequestAnswer);
    // Its words may still be on their way; the kind is on the order itself.
    const waiting = longestWaiting(useCardShopperRequests(order), kind);
    return (
        <div data-shopper-band="waiting" onClick={(e) => e.stopPropagation()}>
            <ShopperTile
                tone="waiting"
                icon={SHOPPER_REQUEST_ICON[kind]}
                title={t(`orders.shopperRequest.title.${kind}`)}
                mark={waiting && <Age text={getOrderAge(waiting.created_at, language)} />}
                words={waiting && <ShopperRequestWords request={waiting} />}
                action={
                    can(PERMISSIONS.EDIT_ORDERS) && (
                        <button
                            type="button"
                            onClick={onAnswer}
                            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-foreground px-4 text-[13px] font-bold text-[var(--card-bg)] transition-colors hover:bg-foreground/85 @lg:h-10"
                        >
                            <MessageCircleReply className="h-4 w-4" aria-hidden="true" />
                            {t("orders.shopperBand.answer")}
                        </button>
                    )
                }
            />
        </div>
    );
}

function AnsweringTile({ order, kind, onCancel, onClose }: { order: Order; kind: RequestKind; onCancel?: () => void; onClose: () => void }) {
    const { t, language } = useLanguage();
    const seen = useCardShopperRequests(order);
    // The order's own list also holds a request too old for the cards' shared read.
    const { data: rows = seen } = useShopperRequests(order);
    const waiting = longestWaiting(rows, kind);
    const request = waiting ?? rows.find((r) => r.kind === kind);
    return (
        <div data-shopper-band="answering" onClick={(e) => e.stopPropagation()}>
            <ShopperTile
                tone={waiting ? "waiting" : "agreed"}
                icon={waiting ? SHOPPER_REQUEST_ICON[kind] : CircleCheck}
                title={t(waiting ? `orders.shopperRequest.title.${kind}` : "orders.shopperBand.answered")}
                mark={waiting && <Age text={getOrderAge(waiting.created_at, language)} />}
                words={
                    waiting ? (
                        <ShopperRequestWords request={waiting} />
                    ) : (
                        request?.reply && <p dir="auto" className="text-left text-[13px]">{t("orders.shopperRequest.youSaid", { reply: request.reply })}</p>
                    )
                }
                action={
                    <span className="flex items-center gap-2">
                        {request && !waiting && <ShopperTellButton order={order} request={request} />}
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={t("orders.shopperBand.close")}
                            title={t("orders.shopperBand.close")}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card-bg)] text-foreground ring-1 ring-black/[0.06] transition-colors hover:bg-[var(--background)] dark:ring-white/10"
                        >
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </span>
                }
            >
                {waiting && <CardShopperAnswer order={order} request={waiting} onCancel={onCancel} onFail={onClose} />}
            </ShopperTile>
        </div>
    );
}

/** How long the shopper has waited, in the shape of the card's own age pill. */
function Age({ text }: { text: string }) {
    return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-200/60 px-2 py-0.5 text-[11px] font-bold text-rose-900 dark:bg-rose-400/20 dark:text-rose-100">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {text}
        </span>
    );
}
