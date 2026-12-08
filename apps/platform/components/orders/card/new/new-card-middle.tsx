"use client";

import { CopyPlus, FileText, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardProducts } from "../card-products";
import { CardPhones } from "../card-phones";
import { CustomerOrdersChip } from "../customer-orders-chip";
import { baseOrderId } from "../card-order-id";
import { NewCardAddress } from "./new-card-address";
import type { OrderCardModel } from "../use-order-card-model";

const HISTORY_STATUSES = new Set(["new", "contacted", "confirmed", "in_transit", "return_pending"]);

/**
 * Middle of the new card: the products (with the flags that belong to them),
 * the phone line with the customer facts beside it, then the notes. The two
 * history tags of the old card («طلبات سابقة مرفوضة», «ما رد قبل») became a
 * soft red glow on the number, with the words on hover (Ali, round 6).
 */
export function NewCardMiddle({ m }: { m: OrderCardModel }) {
    const { actualInternalNotes, actualNotes, duplicateAlert, isVerifiedCustomer, onViewDetails, order, previousOrder, riskAssessment, riskLevel, t } = m;
    const history = riskAssessment?.historicalData;
    const riskShown = (riskLevel === "high" || riskLevel === "blocked" || riskLevel === "medium") && HISTORY_STATUSES.has(order.status);
    const alarm = riskShown
        ? [
            (history?.rejectedCustomerFaultCount ?? 0) > 0 ? t("orders.card.prevRejected") : null,
            (history?.noResponseCount ?? 0) > 0 ? t("orders.card.prevNoResponse") : null,
        ].filter(Boolean).join(" · ") || undefined
        : undefined;
    const refunds = riskShown ? (history?.refundCount ?? 0) : 0;
    const notesShown = order.status !== "pending_checkout" && (actualNotes || actualInternalNotes || order.delivery_note);

    const twoPhones = Boolean(order.secondary_phone);
    const historyChips = (
        <>
            <CustomerOrdersChip m={m} />
            {!order.is_return && previousOrder && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails(previousOrder);
                    }}
                    title={`${t("orders.card.viewPrevious")} · ${previousOrder.order_id}`}
                    aria-label={`${t("orders.card.viewPrevious")} · ${previousOrder.order_id}`}
                    className={cn(
                        "inline-flex h-6 flex-shrink-0 items-center gap-1 rounded-full border px-2 text-[11px] font-bold transition-colors",
                        isVerifiedCustomer
                            ? "border-emerald-200 bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                            : "border-orange-200 bg-orange-100 text-orange-700 hover:bg-orange-200",
                    )}
                >
                    <CopyPlus className="h-3 w-3" />
                    {/* Just the shop's short number («#4750»): the words and the 10-digit id pushed it off the card. The hover says the rest. */}
                    #{previousOrder.sequence_number ?? baseOrderId(previousOrder.order_id)}
                </button>
            )}
            {refunds > 0 && (
                <span className="inline-flex h-6 flex-shrink-0 items-center gap-1 rounded-full border border-purple-200 bg-purple-100 px-2 text-[11px] font-bold text-purple-700">
                    <RotateCcw className="h-3 w-3" />
                    {t("orders.card.prevRefunded", { count: refunds })}
                </span>
            )}
        </>
    );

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
                {!twoPhones && historyChips}
            </div>

            {/* Two numbers fill the phone line: the customer's history moves to its own line under them. */}
            {twoPhones && (
                <div data-card-area="customer-facts" className="flex max-w-full items-center gap-2 whitespace-nowrap empty:hidden">
                    {historyChips}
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
