"use client";

import { FileText, RotateCcw } from "lucide-react";
import { CardProducts } from "../card-products";
import { CardPhones } from "../card-phones";
import { NewCardAddress } from "./new-card-address";
import type { OrderCardModel } from "../use-order-card-model";
import { usePlanFeature } from "@/hooks/use-plan-feature";

const HISTORY_STATUSES = new Set(["new", "contacted", "confirmed", "in_transit", "return_pending"]);

/**
 * Middle of the new card: the products (with the flags that belong to them),
 * the phone line (past refunds beside it), then the notes. «طلبين» and the
 * previous order live in the customer column (Ali, round 12). The two
 * history tags of the old card («طلبات سابقة مرفوضة», «ما رد قبل») became a
 * soft red glow on the number, with the words on hover (Ali, round 6).
 * These past-behaviour marks are Team's (orders.pro, plans round 8); Start
 * keeps the risk colour only.
 */
export function NewCardMiddle({ m }: { m: OrderCardModel }) {
    const { actualInternalNotes, actualNotes, duplicateAlert, order, riskAssessment, riskLevel, t } = m;
    const history = riskAssessment?.historicalData;
    const behaviour = usePlanFeature("orders.pro").allowed;
    const riskShown = behaviour && (riskLevel === "high" || riskLevel === "blocked" || riskLevel === "medium") && HISTORY_STATUSES.has(order.status);
    const alarm = riskShown
        ? [
            (history?.rejectedCustomerFaultCount ?? 0) > 0 ? t("orders.card.prevRejected") : null,
            (history?.noResponseCount ?? 0) > 0 ? t("orders.card.prevNoResponse") : null,
        ].filter(Boolean).join(" · ") || undefined
        : undefined;
    const refunds = riskShown ? (history?.refundCount ?? 0) : 0;
    const refundsChip = (
        <span className="inline-flex h-6 flex-shrink-0 items-center gap-1 rounded-full border border-purple-200 bg-purple-100 px-2 text-[11px] font-bold text-purple-700">
            <RotateCcw className="h-3 w-3" />
            {t("orders.card.prevRefunded", { count: refunds })}
        </span>
    );
    const twoPhones = Boolean(order.secondary_phone);
    const notesShown = order.status !== "pending_checkout" && (actualNotes || actualInternalNotes || order.delivery_note);

    return (
        <div data-card-area="details" className="flex min-w-[200px] flex-1 flex-col items-start gap-2 overflow-hidden">
            <div className="flex min-w-0 max-w-full items-center gap-2">
                {/* One line: names give way, flags never do; an offer marks its own product. */}
                <div className="flex min-w-0 items-center gap-2 [&_[data-card-area=product]]:min-w-0">
                    <CardProducts m={m} showReason={false} showUnsent={false} showPieces={false} oneLine duplicateShown={Boolean(duplicateAlert)} />
                </div>

            </div>

            <div data-card-area="contact" className="flex max-w-full items-center gap-2 whitespace-nowrap text-[15px]">
                <div className="flex items-center gap-4 [&_.font-mono]:text-[15px]">
                    <CardPhones m={m} alarm={alarm} />
                </div>
                {refunds > 0 && !twoPhones && refundsChip}
            </div>

            {/* Two numbers fill the phone line: past refunds move to their own line under them. */}
            {refunds > 0 && twoPhones && (
                <div data-card-area="customer-facts" className="flex max-w-full items-center gap-2 whitespace-nowrap">
                    {refundsChip}
                </div>
            )}

            <NewCardAddress m={m} inline />

            {notesShown && (
                <div data-card-area="notes" className="flex max-w-full items-center gap-2">
                    {actualNotes && (
                        <span className="flex min-w-0 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-700">
                            <FileText className="h-3 w-3 flex-shrink-0" />
                            <span className="truncate" dir="auto" title={actualNotes}>{actualNotes}</span>
                        </span>
                    )}
                    {actualInternalNotes && (
                        <span className="flex min-w-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-xs text-blue-700">
                            <FileText className="h-3 w-3 flex-shrink-0" />
                            <span className="truncate" dir="auto" title={actualInternalNotes}>{actualInternalNotes}</span>
                        </span>
                    )}
                    {order.delivery_note && (
                        <span className="flex min-w-0 items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-2 py-1 text-xs text-teal-800">
                            <FileText className="h-3 w-3 flex-shrink-0" />
                            <span className="truncate" dir="auto" title={order.delivery_note}>{order.delivery_note}</span>
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
