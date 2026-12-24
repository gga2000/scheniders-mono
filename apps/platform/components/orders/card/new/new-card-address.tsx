"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Landmark, MapPin, Signpost } from "lucide-react";
import { COD_RISK_REASON_LABELS, codRiskReasonsOf } from "@scheniders/shared";
import { HighlightedText } from "@scheniders/ui/highlighted-text";
import { governorateNumber } from "@/lib/address-validator";
import { addressParts } from "@/lib/orders/address-area";
import { cn } from "@/lib/utils";
import { CustomerReplyFlag } from "../customer-reply-flag";
import { WhatsAppUnsentFlag } from "../whatsapp-unsent-flag";
import type { OrderCardModel } from "../use-order-card-model";

/**
 * Address column of the new card, right aligned the way Arabic addresses read
 * (Ali): a route of governorate (with its list number), area (street quiet
 * under it) and nearest landmark. «العنوان ناقص» and the «ما اندزت» WhatsApp
 * pair sit under the address (Ali, rounds 7 and 13).
 */
export function NewCardAddress({ m, inline = false }: { m: OrderCardModel; inline?: boolean }) {
    const { confirmByHand, editable, fullAddress, governorateCode, localSearchQuery, order, t } = m;
    const details = order.address_details?.trim() ?? "";
    const { area, street, landmark } = addressParts(details, order.city);
    const number = governorateNumber(governorateCode);
    // «العنوان ناقص» says something about the address, so it sits under it, not in the product row (Ali, round 13).
    const addressIncomplete = order.needs_attention && codRiskReasonsOf(order.attention_reasons).includes("address_incomplete");
    const addressWarning = addressIncomplete ? (
        <span data-address-warning="" className="inline-flex h-[22px] flex-shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-amber-200 bg-amber-100 px-2 text-[11px] font-bold text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {COD_RISK_REASON_LABELS.address_incomplete.ar}
        </span>
    ) : null;
    if (inline) {
        // A card narrower than 1260 px: the address joins the middle, under the phone
        // (the «ما اندزت» pair under it, as in the address column).
        return (
            <div data-card-area="address" className="flex max-w-full flex-col items-start gap-1.5 @min-[1260px]/new-card:hidden">
                <div className="flex max-w-full min-w-0 items-center gap-1.5 text-[13px]">
                    {order.city && <span className="flex-shrink-0 font-bold text-foreground">{order.city}</span>}
                    {number ? <NumberTile n={number} /> : null}
                    <span className="min-w-0 truncate text-muted" title={fullAddress || undefined}>
                        {editable(
                            "address_details",
                            details,
                            area ? (
                                <>
                                    <span className="font-semibold text-foreground"><HighlightedText text={area} query={localSearchQuery} /></span>
                                    {street && <> <HighlightedText text={street} query={localSearchQuery} /></>}
                                    {landmark && <> · <HighlightedText text={landmark} query={localSearchQuery} /></>}
                                </>
                            ) : (
                                t("orders.card.noAddressDetails")
                            ),
                        )}
                    </span>
                </div>
                <div className="flex flex-shrink-0 items-center gap-1.5 empty:hidden">
                    {addressWarning}
                    <CustomerReplyFlag order={order} t={t} size="small" />
                    <WhatsAppUnsentFlag order={order} t={t} onConfirmByHand={confirmByHand} size="small" />
                </div>
            </div>
        );
    }
    return (
        <div data-card-area="address" className="hidden w-[176px] min-w-[176px] flex-shrink-0 flex-col items-end justify-center gap-2 self-stretch @min-[1260px]/new-card:flex">
            {/* A route, read top to bottom like directions (Ali, round 13 "B"): governorate
                with its list number, the area with a pin, the nearest landmark, joined by a
                dotted line through the step marks on the right. */}
            <div data-address-route="" className="flex max-w-full flex-col items-end" title={fullAddress || undefined}>
                <RouteStep last={false} mark={number ? <NumberTile n={number} /> : <span className="h-2 w-2 rounded-full bg-stone-300 dark:bg-white/25" />}>
                    <span dir="auto" className="truncate text-right text-[15.5px] font-extrabold leading-[22px] text-foreground" title={order.city || undefined}>
                        {order.city ? <HighlightedText text={order.city} query={localSearchQuery} /> : governorateCode}
                    </span>
                </RouteStep>
                <RouteStep
                    last={!landmark && !street}
                    mark={
                        details ? (
                            <StepCircle tone="area"><MapPin className="h-[11px] w-[11px]" strokeWidth={2.4} /></StepCircle>
                        ) : (
                            <span className="relative flex h-2.5 w-2.5" title={t("orders.card.noAddressDetails")}>
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-yellow-400 opacity-75" />
                                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-yellow-500" />
                            </span>
                        )
                    }
                >
                    <span className="flex min-w-0 flex-col items-end">
                        {editable(
                            "address_details",
                            details,
                            area ? (
                                <span data-address-area="" dir="auto" className="truncate text-right text-[14.5px] font-bold leading-5 text-foreground">
                                    <HighlightedText text={area} query={localSearchQuery} />
                                </span>
                            ) : (
                                <span className="text-[13px] leading-5 text-muted">{t("orders.card.noAddressDetails")}</span>
                            ),
                        )}
                    </span>
                </RouteStep>
                {street && (
                    // Every line after the area carries a mark (Ali, round 14): the street a signpost.
                    <RouteStep last={!landmark} mark={<StepCircle tone="street"><Signpost className="h-[10.5px] w-[10.5px]" strokeWidth={2.4} /></StepCircle>}>
                        <span data-address-street="" dir="auto" className="line-clamp-2 text-right text-[12.5px] leading-[18px] text-muted">
                            <HighlightedText text={street} query={localSearchQuery} />
                        </span>
                    </RouteStep>
                )}
                {landmark && (
                    <RouteStep last mark={<StepCircle tone="landmark"><Landmark className="h-[10.5px] w-[10.5px]" strokeWidth={2.4} /></StepCircle>}>
                        <span data-address-landmark="" dir="auto" className="line-clamp-2 text-right text-[12.5px] font-medium leading-[18px] text-stone-600 dark:text-white/70">
                            <HighlightedText text={landmark} query={localSearchQuery} />
                        </span>
                    </RouteStep>
                )}
            </div>
            <div className="flex w-max items-center gap-1.5 empty:hidden">
                {addressWarning}
                <CustomerReplyFlag order={order} t={t} size="small" />
                <WhatsAppUnsentFlag order={order} t={t} onConfirmByHand={confirmByHand} size="small" />
            </div>
        </div>
    );
}

/** One step of the route: its words, then its mark on the right with the dotted line on to the next step. */
export function RouteStep({ mark, last, children }: { mark: ReactNode; last: boolean; children: ReactNode }) {
    return (
        <div className="flex max-w-full items-stretch gap-2">
            <div className={cn("flex min-w-0 flex-col items-end", !last && "pb-1.5")}>{children}</div>
            <span aria-hidden="true" className="flex w-[22px] flex-shrink-0 flex-col items-center">
                <span className="flex min-h-[18px] items-center justify-center">{mark}</span>
                {!last && <span className="mt-0.5 w-0 flex-1 border-r-[1.5px] border-dashed border-stone-300 dark:border-white/15" />}
            </span>
        </div>
    );
}

/** The governorate's number, the same amber tile as the order window's governorate list. */
export function NumberTile({ n }: { n: number }) {
    return (
        <span className="flex h-[22px] w-[22px] items-center justify-center rounded-[7px] bg-amber-100 font-mono text-[11.5px] font-bold tabular-nums text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
            {n}
        </span>
    );
}

export function StepCircle({ tone, children }: { tone: "area" | "street" | "landmark"; children: ReactNode }) {
    return (
        <span
            className={cn(
                "flex h-[18px] w-[18px] items-center justify-center rounded-full border",
                tone === "area" && "border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
                tone === "street" && "border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-300",
                tone === "landmark" && "border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
            )}
        >
            {children}
        </span>
    );
}
