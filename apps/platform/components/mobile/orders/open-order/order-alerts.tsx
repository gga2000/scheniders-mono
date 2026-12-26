"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { MARK_ICONS } from "@/components/mobile/orders/order-marks";
import { gapLabel } from "@/components/orders/duplicate-alert-banner";
import { useLanguage } from "@/hooks/use-language";
import { useStatusLabel } from "@/hooks/use-status-label";
import type { DuplicateWindowAlert } from "@/lib/duplicate-window";
import { OPEN_ORDER_PLACE, type PhoneMark, type PhoneMarkTone } from "@/lib/orders/phone-marks";
import { cn, getBaseOrderId } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";

const TILE: Record<PhoneMarkTone, string> = {
    danger: "bg-red-600 text-white",
    warn: "bg-amber-400 text-amber-950",
    info: "bg-blue-100 text-blue-900 dark:bg-blue-400/20 dark:text-blue-100",
    calm: "bg-foreground/[0.06] text-foreground",
    practice: "bg-purple-200 text-purple-950",
};

/**
 * What to know before touching this order, in full sentences over the rest of
 * it: what the customer pressed on WhatsApp, what the courier did, a risk, a
 * twin order. Most orders have nothing here.
 */
export function OrderAlerts({ marks, twins }: { marks: readonly PhoneMark[]; twins?: DuplicateWindowAlert }) {
    const lines = marks.filter(({ id }) => OPEN_ORDER_PLACE[id] === "line");
    if (lines.length === 0) return null;
    return (
        <ul data-testid="phone-order-alerts" className="space-y-4 pb-2 pt-1.5">
            {lines.map((mark) => (
                <li key={`${mark.id}-${mark.text}`} data-mark={mark.id}>
                    {mark.id === "duplicate" && twins ? <TwinLine mark={mark} twins={twins} /> : <AlertLine {...mark} />}
                </li>
            ))}
        </ul>
    );
}

function AlertLine({ id, tone, text, detail, opens = false }: PhoneMark & { opens?: boolean }) {
    const { language } = useLanguage();
    const Icon = MARK_ICONS[id];
    const Forward = language === "ar" ? ChevronLeft : ChevronRight;
    return (
        <div className="flex items-center gap-3 text-start">
            <span aria-hidden="true" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", TILE[tone])}><Icon className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold leading-snug text-foreground">{text}</p>
                {/* dir="auto": a reason the shop typed itself. */}
                {detail && <p dir="auto" className="mt-0.5 text-start text-[15px] leading-snug text-[var(--foreground-muted)]">{detail}</p>}
            </div>
            {opens && <Forward className="h-5 w-5 shrink-0 text-[var(--foreground-muted)]" aria-hidden="true" />}
        </div>
    );
}

/** The customer's other order within the same days: a tap opens it over this one. */
function TwinLine({ mark, twins }: { mark: PhoneMark; twins: DuplicateWindowAlert }) {
    const { t } = useLanguage();
    const statusLabel = useStatusLabel();
    const openOrderDetails = useOrderStore((state) => state.openOrderDetails);
    const { primary, severity } = twins;
    const other = t("phone.order.sameCustomer", { number: getBaseOrderId(primary.order_id), status: statusLabel(primary.status, primary.is_return) });
    return (
        <button type="button" onClick={() => openOrderDetails(primary)} aria-haspopup="dialog" className="block w-full rounded-[18px] active:opacity-70">
            <AlertLine {...mark} text={t(severity === "critical" ? "orders.duplicate.titleCritical" : "orders.duplicate.titleWarning")} detail={`${other} · ${gapLabel(twins, t)}`} opens />
        </button>
    );
}
