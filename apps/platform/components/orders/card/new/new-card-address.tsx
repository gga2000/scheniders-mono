"use client";

import { HighlightedText } from "@scheniders/ui/highlighted-text";
import { addressArea } from "@/lib/orders/address-area";
import { WhatsAppUnsentFlag } from "../whatsapp-unsent-flag";
import type { OrderCardModel } from "../use-order-card-model";

/**
 * Address column of the new card, in two steps (Ali, after launch): a small
 * label line for where in the country (code + governorate), then the place
 * itself: the area name big and bold, the street quiet under it. Right
 * aligned, the way Arabic addresses read (Ali). The «ما اندزت» WhatsApp pair
 * sits under the address (Ali, round 7).
 */
export function NewCardAddress({ m, inline = false }: { m: OrderCardModel; inline?: boolean }) {
    const { confirmByHand, editable, fullAddress, governorateCode, localSearchQuery, order, t } = m;
    const details = order.address_details?.trim() ?? "";
    const { area, rest } = addressArea(details, order.city);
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
                        {editable(
                            "address_details",
                            details,
                            area ? (
                                <>
                                    <span className="font-semibold text-foreground"><HighlightedText text={area} query={localSearchQuery} /></span>
                                    {rest && <> <HighlightedText text={rest} query={localSearchQuery} /></>}
                                </>
                            ) : (
                                t("orders.card.noAddressDetails")
                            ),
                        )}
                    </span>
                </div>
                <div className="flex flex-shrink-0 items-center gap-1.5 empty:hidden">
                    <WhatsAppUnsentFlag order={order} t={t} onConfirmByHand={confirmByHand} size="small" />
                </div>
            </div>
        );
    }
    return (
        <div data-card-area="address" className="hidden w-[176px] min-w-[176px] flex-shrink-0 flex-col items-end gap-1.5 @min-[1260px]/new-card:flex">
            {/* 1. Where in the country: code + governorate, a label above the place. */}
            {(order.city || governorateCode) && (
                <div className="flex max-w-full items-center gap-1.5">
                    {governorateCode && (
                        <span className="flex-shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold leading-none text-emerald-700">
                            {governorateCode}
                        </span>
                    )}
                    {order.city && (
                        <span dir="auto" className="truncate text-right text-[13px] font-semibold text-foreground/70" title={order.city}>
                            <HighlightedText text={order.city} query={localSearchQuery} />
                        </span>
                    )}
                </div>
            )}
            {/* 2. The place itself: the area in bold, the street quiet under it. */}
            <div className="flex max-w-full items-start gap-1.5" title={fullAddress || undefined}>
                {!details && (
                    <span className="relative mt-1.5 flex h-2.5 w-2.5 flex-shrink-0" title={t("orders.card.noAddressDetails")}>
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-yellow-400 opacity-75" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-yellow-500" />
                    </span>
                )}
                <span className="flex min-w-0 flex-col items-end gap-0.5">
                    {editable(
                        "address_details",
                        details,
                        area ? (
                            <>
                                <span data-address-area="" dir="auto" className="truncate text-right text-[15px] font-bold leading-tight text-foreground">
                                    <HighlightedText text={area} query={localSearchQuery} />
                                </span>
                                {rest && (
                                    <span dir="auto" className="line-clamp-2 text-right text-[12.5px] leading-snug text-muted">
                                        <HighlightedText text={rest} query={localSearchQuery} />
                                    </span>
                                )}
                            </>
                        ) : (
                            <span className="text-[13px] text-muted">{t("orders.card.noAddressDetails")}</span>
                        ),
                    )}
                </span>
            </div>
            <div className="flex w-max items-center gap-1.5 empty:hidden">
                <WhatsAppUnsentFlag order={order} t={t} onConfirmByHand={confirmByHand} size="small" />
            </div>
        </div>
    );
}
