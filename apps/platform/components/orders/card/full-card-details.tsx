"use client";

import { HighlightedText } from "@scheniders/ui/highlighted-text";
import { MapPin, FileText } from "lucide-react";
import type { OrderCardModel } from "./use-order-card-model";
import { CardProducts } from "./card-products";
import { CardPhones } from "./card-phones";

/** One section of the full order card; see FullOrderCard in ../order-card.tsx. */
export function FullCardDetails({ m }: { m: OrderCardModel }) {
    const { actualInternalNotes, actualNotes, compact, editable, fullAddress, governorateCode, localSearchQuery, order, t } = m;
    return (
        <>
            {/* CENTER SECTION: Product, Phone, Address. Tablet sizes:
                app/orders/orders-card-tablet.css (data-card-area). */}
            <div data-card-area="details" className="flex-1 min-w-0 space-y-2 hidden md:block overflow-hidden">
                <CardProducts m={m} />

                {/* Phone & Address Row - Desktop only. On a tablet the address
                    gets a line of its own (and on the narrowest card a place under
                    the customer); the phones wrapper only exists for that, it is
                    display: contents everywhere else. */}
                <div data-card-area="contact" className="hidden md:flex items-center gap-4 text-sm overflow-hidden">
                    <div data-card-area="phones" className="contents">
                    <CardPhones m={m} />
                    </div>

                    {/* Divider */}
                    {fullAddress && (
                        <>
                            <span data-card-area="address-divider" className="text-[var(--card-border)]">|</span>
                            {/* Address */}
                            <div data-card-area="address" className="flex items-center gap-1.5 text-muted flex-1 min-w-0">
                                {/* Only show warning if address_details is empty */}
                                {(!order.address_details || order.address_details.trim() === '') && (
                                    <span
                                        className="relative flex h-2.5 w-2.5 flex-shrink-0"
                                        title={t("orders.card.noAddressDetails")}
                                    >
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75" />
                                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-yellow-500" />
                                    </span>
                                )}
                                <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                                <span data-card-area="address-text" className="truncate text-right" title={fullAddress}>{editable("address_details", order.address_details || "", <HighlightedText text={fullAddress} query={localSearchQuery} />)}</span>
                                {/* Show governorate code - computed from stored value or extracted from city */}
                                {governorateCode && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[11px] font-semibold flex-shrink-0">
                                        {governorateCode}
                                    </span>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {/* Notes Row - Order Notes (amber) and Internal Notes (blue) - hidden in semi-compact and for abandoned orders */}
                {compact === 0 && order.status !== "pending_checkout" && (
                    <div data-card-area="notes" className="flex flex-wrap gap-2">
                        {actualNotes && (
                            <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1 max-w-full overflow-hidden border border-amber-200">
                                <FileText className="w-3 h-3 flex-shrink-0" />
                                {/* dir="auto": an Arabic note (and the reorder chip) reads right to left inside the LTR page. */}
                                <span className="truncate" dir="auto" title={actualNotes}>{actualNotes}</span>
                            </div>
                        )}
                        {actualInternalNotes && (
                            <div className="flex items-center gap-1.5 text-xs text-blue-700 bg-blue-50 rounded-lg px-2 py-1 max-w-full overflow-hidden border border-blue-200">
                                <FileText className="w-3 h-3 flex-shrink-0" />
                                <span className="truncate" dir="auto" title={actualInternalNotes}>{actualInternalNotes}</span>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </>
    );
}
