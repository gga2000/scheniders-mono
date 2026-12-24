"use client";

import { useState } from "react";
import { ChevronDown, CircleCheck, MessageCircleReply, PencilLine } from "lucide-react";
import { useCardShopperRequests } from "@/hooks/use-shopper-request-board";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { getOrderAge } from "@/lib/order-format-utils";
import { SHOPPER_REQUEST_ICON } from "@/lib/orders/shopper-request-icon";
import { shopperRequestText } from "@/lib/orders/shopper-request-text";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { ShopperRequests } from "../shopper-requests";
import { PulseDot } from "./pulse-dot";

/** The shopper's own changes matter until the parcel is on its way. */
const BEFORE_THE_ROAD: ReadonlySet<string> = new Set(["new", "contacted", "no_response", "confirmed"]);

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
export function ShopperBand(props: ShopperBandProps) {
    const { order } = props;
    // Kept here, so the answer stays open for the WhatsApp step after the order
    // itself no longer waits for anything.
    const [answering, setAnswering] = useState(false);
    const edited = BEFORE_THE_ROAD.has(order.status) && !!order.shopper_edited?.length;
    // Only these can have a request to show, so other pages of orders read nothing.
    const mayAsk = answering || !!order.shopper_request || order.status === "in_transit";
    return (
        <>
            {edited && <EditedLine parts={order.shopper_edited ?? []} />}
            {mayAsk && <RequestLine {...props} answering={answering} onAnswering={setAnswering} />}
        </>
    );
}

function EditedLine({ parts }: { parts: NonNullable<Order["shopper_edited"]> }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div
            data-shopper-band="edited"
            className="flex items-center gap-2 border-t border-dashed border-sky-200 bg-sky-50/70 py-2 pl-6 pr-4 text-[13px] text-sky-900 dark:border-sky-400/25 dark:bg-sky-400/[0.07] dark:text-sky-200"
        >
            <PencilLine className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span dir={dir} className="min-w-0 text-left">
                {t("orders.shopperBand.edited")} <b className="font-bold">{parts.map((p) => t(`orders.shopperBand.part.${p}`)).join(t("orders.shopperBand.and"))}</b>
            </span>
        </div>
    );
}

function RequestLine({ order, onCancel, onOpen, answering, onAnswering }: ShopperBandProps & { answering: boolean; onAnswering: (open: boolean) => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { can } = usePermission();
    const requests = useCardShopperRequests(order);

    const kind = order.shopper_request ?? null;
    // Same pick as the order's own mark: the one that waits longest.
    const waiting = kind ? requests.findLast((r) => r.status === "open" && r.kind === kind) : undefined;
    // On the road the last answer about the delivery still tells people what to do.
    const agreed = !kind && order.status === "in_transit" ? requests.find((r) => r.kind === "not_home" && r.status === "done") : undefined;
    const shown = waiting ?? agreed;
    const shownKind = kind ?? agreed?.kind;
    if (!shownKind && !answering) return null;

    const Icon = kind ? SHOPPER_REQUEST_ICON[kind] : CircleCheck;
    const mayAnswer = !!kind && can(PERMISSIONS.EDIT_ORDERS);
    return (
        <div
            data-shopper-band={kind ? "waiting" : "agreed"}
            onClick={(e) => e.stopPropagation()}
            className={cn(
                "border-t border-dashed",
                kind
                    ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-400/25 dark:bg-rose-500/[0.09] dark:text-rose-100"
                    : "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-400/20 dark:bg-emerald-500/[0.06] dark:text-emerald-200",
            )}
        >
            <div className="flex items-center gap-2.5 py-2 pl-6 pr-4 text-[13px]">
                {kind && <PulseDot className="text-rose-500" />}
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p dir={dir} className="min-w-0 flex-1 text-left leading-snug">
                    <b className="font-bold">{shownKind ? t(kind ? `orders.shopperRequest.title.${shownKind}` : "orders.shopperBand.agreed") : t("orders.shopperBand.answered")}</b>
                    {shown && !answering && <> · <bdi>{shopperRequestText(shown, t, language)}</bdi></>}
                    {waiting && !answering && <span className="whitespace-nowrap text-xs opacity-70"> · {getOrderAge(waiting.created_at, language)}</span>}
                </p>
                {(mayAnswer || answering) && (
                    <button
                        type="button"
                        aria-expanded={onOpen ? undefined : answering}
                        onClick={() => (onOpen ? onOpen() : onAnswering(!answering))}
                        className={cn(
                            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition-colors",
                            answering
                                ? "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-[var(--background)]"
                                : "bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-600",
                        )}
                    >
                        {answering ? <ChevronDown className="h-4 w-4 rotate-180" aria-hidden="true" /> : <MessageCircleReply className="h-4 w-4" aria-hidden="true" />}
                        {t(answering ? "orders.shopperBand.close" : "orders.shopperBand.answer")}
                    </button>
                )}
            </div>
            {answering && (
                <div className="px-4 pb-3 pl-6">
                    <ShopperRequests order={order} onCancel={onCancel} />
                </div>
            )}
        </div>
    );
}
