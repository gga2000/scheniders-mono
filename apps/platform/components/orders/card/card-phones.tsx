"use client";

import { HighlightedPhone } from "../highlighted-phone";
import { cn } from "@/lib/utils";
import { validatePhoneDetailed } from "@/lib/order-utils";
import { MessageCircle, Phone, ClipboardCopy } from "lucide-react";
import type { OrderCardModel } from "./use-order-card-model";

/**
 * The customer's phone(s) on the full card: WhatsApp-line icon, a red ping
 * when the number is not valid, the duplicate mark. `alarm` (new card) gives
 * the first number a soft red glow and says why on hover.
 */
export function CardPhones({ m, alarm }: { m: OrderCardModel; alarm?: string }) {
    const { editable, hasDuplicates, isVerifiedCustomer, localSearchQuery, order, primaryIsWhatsApp, secondaryIsWhatsApp, t } = m;
    return (
        <>
            {/* Primary Phone */}
            <div
                data-phone-alarm={alarm ? "" : undefined}
                title={alarm}
                className={cn(
                    "flex items-center gap-1.5 text-foreground",
                    alarm && "-mx-2 rounded-lg bg-rose-50/80 px-2 py-0.5 text-rose-700 shadow-[0_0_0_1px_rgba(239,83,80,0.22),0_0_12px_rgba(239,83,80,0.22)] dark:bg-rose-500/10 dark:text-rose-300"
                )}
            >
                {/* Validation indicator */}
                {!validatePhoneDetailed(order.phone).isValid && (
                    <span className="relative flex h-2.5 w-2.5" title={validatePhoneDetailed(order.phone).errorMessageAr}>
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
                    </span>
                )}
                {primaryIsWhatsApp ? (
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-500" aria-label={t("orders.phone.whatsappLine")} />
                ) : (
                    <Phone className="w-3.5 h-3.5 text-muted" />
                )}
                <span className={cn(
                    "font-mono text-sm",
                    !validatePhoneDetailed(order.phone).isValid && "text-red-600 dark:text-rose-400",
                    hasDuplicates && !isVerifiedCustomer && "text-orange-600 font-semibold dark:text-orange-400",
                    hasDuplicates && isVerifiedCustomer && "text-emerald-600 font-semibold dark:text-emerald-400",
                    !(!validatePhoneDetailed(order.phone).isValid) && !(hasDuplicates) && "dark:text-[#D4D4D4]",
                    // The stated contact line wins the colour: it is the number to dial.
                    primaryIsWhatsApp && validatePhoneDetailed(order.phone).isValid && "text-emerald-600 font-semibold dark:text-emerald-400",
                    // A customer who rejected or did not answer before: the number itself warns (new card).
                    alarm && "font-semibold text-rose-700 dark:text-rose-300"
                )}>
                    {editable("phone", order.phone || "", <HighlightedPhone phone={order.phone} query={localSearchQuery} />, "font-mono")}
                </span>
                {/* Duplicate/Returning customer icon next to phone */}
                {hasDuplicates && (
                    <ClipboardCopy className={cn(
                        "w-3.5 h-3.5",
                        isVerifiedCustomer ? "text-emerald-500" : "text-orange-500"
                    )} />
                )}
            </div>

            {/* Secondary Phone */}
            {order.secondary_phone && (
                <>
                    <span className="text-[var(--card-border)]">|</span>
                    <div className="flex items-center gap-1.5 text-foreground">
                        {/* Validation indicator */}
                        {!validatePhoneDetailed(order.secondary_phone).isValid && (
                            <span className="relative flex h-2.5 w-2.5" title={validatePhoneDetailed(order.secondary_phone).errorMessageAr}>
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
                            </span>
                        )}
                        {secondaryIsWhatsApp ? (
                            <MessageCircle className="w-3.5 h-3.5 text-emerald-500" aria-label={t("orders.phone.whatsappLine")} />
                        ) : (
                            <Phone className="w-3.5 h-3.5 text-muted" />
                        )}
                        <span className={cn(
                            "font-mono text-sm",
                            !validatePhoneDetailed(order.secondary_phone).isValid && "text-red-600",
                            secondaryIsWhatsApp && validatePhoneDetailed(order.secondary_phone).isValid && "text-emerald-600 font-semibold dark:text-emerald-400"
                        )}>
                            <HighlightedPhone phone={order.secondary_phone} query={localSearchQuery} />
                        </span>
                    </div>
                </>
            )}
        </>
    );
}
