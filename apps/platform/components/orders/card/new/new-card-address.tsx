"use client";

import { HighlightedText } from "@scheniders/ui/highlighted-text";
import { WhatsAppUnsentFlag } from "../whatsapp-unsent-flag";
import type { OrderCardModel } from "../use-order-card-model";

/**
 * Address column of the new card (Ali picked A's structure): governorate code
 * and city in bold, the street quiet under it. The «ما اندزت» WhatsApp pair
 * sits under the address (Ali, round 7).
 */
export function NewCardAddress({ m, inline = false }: { m: OrderCardModel; inline?: boolean }) {
    const { confirmByHand, editable, fullAddress, governorateCode, localSearchQuery, order, t } = m;
    const details = order.address_details?.trim() ?? "";
    if (inline) {
        // A card narrower than 1260 px: the address joins the middle, under the phone
        // (the «ما اندزت» pair under it, as in the address column).
        return (
            <div data-card-area="address" className="flex max-w-full flex-col items-start gap-1.5 @min-[1260px]/new-card:hidden">
                <div className="flex max-w-full min-w-0 items-center gap-1.5 text-[13px]">
                    {governorateCode && (
                        <span className="flex-shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">{governorateCode}</span>
                    )}
                    {order.city && <span className="flex-shrink-0 font-semibold text-foreground">{order.city}</span>}
                    <span className="min-w-0 truncate text-muted" title={fullAddress || undefined}>
                        {editable("address_details", details, <HighlightedText text={details || t("orders.card.noAddressDetails")} query={localSearchQuery} />)}
                    </span>
                </div>
                <div className="flex flex-shrink-0 items-center gap-1.5 empty:hidden">
                    <WhatsAppUnsentFlag order={order} t={t} onConfirmByHand={confirmByHand} size="small" />
                </div>
            </div>
        );
    }
    return (
        <div data-card-area="address" className="hidden min-w-[168px] flex-shrink-0 flex-col items-start gap-1 @min-[1260px]/new-card:flex">
            {(order.city || governorateCode) && (
                <div className="flex max-w-[168px] items-center gap-1.5">
                    {governorateCode && (
                        <span className="flex-shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                            {governorateCode}
                        </span>
                    )}
                    {order.city && (
                        <span className="truncate text-[14.5px] font-semibold text-foreground" title={order.city}>
                            <HighlightedText text={order.city} query={localSearchQuery} />
                        </span>
                    )}
                </div>
            )}
            <div className="flex max-w-[168px] items-start gap-1.5 text-[13px] leading-snug text-muted">
                {!details && (
                    <span className="relative mt-1 flex h-2.5 w-2.5 flex-shrink-0" title={t("orders.card.noAddressDetails")}>
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-yellow-400 opacity-75" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-yellow-500" />
                    </span>
                )}
                <span className="line-clamp-2 min-w-0" title={fullAddress || undefined}>
                    {editable("address_details", details, <HighlightedText text={details || t("orders.card.noAddressDetails")} query={localSearchQuery} />)}
                </span>
            </div>
            <div className="flex w-max items-center gap-1.5 empty:hidden">
                <WhatsAppUnsentFlag order={order} t={t} onConfirmByHand={confirmByHand} size="small" />
            </div>
        </div>
    );
}
