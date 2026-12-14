"use client";

import { Landmark, MapPin, Signpost } from "lucide-react";
import { governorateLabel, toOmsGovernorateCode } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { governorateNumber } from "@/lib/address-validator";
import { addressParts } from "@/lib/orders/address-area";
import { NumberTile, RouteStep, StepCircle } from "@/components/orders/card/new/new-card-address";

/**
 * Where the customer lives, drawn as the Orders card's address route: the
 * governorate with its list number, the area, then the street and the nearest
 * landmark. Right aligned the way Arabic addresses read.
 */
export function RowCardPlace({ customer }: { customer: PaginatedCustomer }) {
    const { t, language } = useLanguage();
    const code = customer.governorate ? toOmsGovernorateCode(customer.governorate) : undefined;
    const number = governorateNumber(code);
    const gov = customer.governorate ? governorateLabel(customer.governorate, language) || customer.governorate : null;
    const details = customer.address_details?.trim() ?? "";
    const { area, street, landmark } = addressParts(details, customer.city);
    const place = area || customer.city || "";

    return (
        <div data-row-card-area="place" className="flex w-[190px] flex-shrink-0 flex-col items-end justify-center self-stretch">
            <div className="flex max-w-full flex-col items-end" title={[gov, customer.city, details].filter(Boolean).join(" · ") || undefined}>
                <RouteStep last={!place && !street && !landmark} mark={number ? <NumberTile n={number} /> : <span className="h-2 w-2 rounded-full bg-stone-300 dark:bg-white/25" />}>
                    <span dir="auto" className="truncate text-right text-[15.5px] font-extrabold leading-[22px] text-foreground">
                        {gov ?? t("customers.card.noPlace")}
                    </span>
                </RouteStep>
                {place && (
                    <RouteStep last={!street && !landmark} mark={<StepCircle tone="area"><MapPin className="h-[11px] w-[11px]" strokeWidth={2.4} /></StepCircle>}>
                        <span dir="auto" className="truncate text-right text-[14.5px] font-bold leading-5 text-foreground">{place}</span>
                    </RouteStep>
                )}
                {street && (
                    <RouteStep last={!landmark} mark={<StepCircle tone="street"><Signpost className="h-[10.5px] w-[10.5px]" strokeWidth={2.4} /></StepCircle>}>
                        <span dir="auto" className="line-clamp-2 text-right text-[12.5px] leading-[18px] text-muted-foreground">{street}</span>
                    </RouteStep>
                )}
                {landmark && (
                    <RouteStep last mark={<StepCircle tone="landmark"><Landmark className="h-[10.5px] w-[10.5px]" strokeWidth={2.4} /></StepCircle>}>
                        <span dir="auto" className="line-clamp-2 text-right text-[12.5px] font-medium leading-[18px] text-stone-600 dark:text-white/70">{landmark}</span>
                    </RouteStep>
                )}
            </div>
        </div>
    );
}
