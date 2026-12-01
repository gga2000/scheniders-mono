"use client";

import { Truck } from "lucide-react";
import { formatIqdNumber } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import type { DeliveryNote } from "@/lib/orders/delivery-note";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** The words of a delivery note; the compact cards put them in the total's tooltip. */
export function deliveryNoteText(note: DeliveryNote | null, t: Translate): string | undefined {
    if (!note) return undefined;
    return note.kind === "fee"
        ? t("orders.card.deliveryIncluded", { amount: formatIqdNumber(note.amount) })
        : t("orders.card.freeDelivery");
}

/**
 * The quiet line under an order's total: «شامل التوصيل 5,000», or
 * «توصيل مجاني» (lib/orders/delivery-note). Muted and small, so the total
 * stays the one number that reads first.
 */
export function DeliveryNoteLine({ note, className }: { note: DeliveryNote | null; className?: string }) {
    const { t } = useLanguage();
    const text = deliveryNoteText(note, t);
    if (!note || !text) return null;
    return (
        <span
            data-delivery-note={note.kind}
            className={cn("inline-flex items-center gap-1 text-[11px] leading-tight text-muted tabular-nums dark:text-[#A1A1A1]", className)}
        >
            <Truck className="h-3 w-3 shrink-0" aria-hidden="true" />
            {text}
        </span>
    );
}
