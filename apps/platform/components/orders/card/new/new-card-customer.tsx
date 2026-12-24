"use client";

import { AbandonedCartBadge } from "@/components/orders/abandoned-cart-badge";
import { RiskBadge } from "@/components/orders/risk-badge";
import { OrderShield } from "@/components/orders/shield/order-shield";
import { HighlightedText } from "@scheniders/ui/highlighted-text";
import { cn } from "@/lib/utils";
import { formatShortDate, formatTime, getStatusBadgeStyle, SETTLED_STATUSES } from "@/lib/order-format-utils";
import { AlertTriangle, Archive as ArchiveIcon, CalendarClock, Clock, FlaskConical, Pin, Sparkles } from "lucide-react";
import { SourceBadge } from "../source-badge";
import { CustomerOrdersChip } from "../customer-orders-chip";
import { PreviousOrderChip } from "./previous-order-chip";
import { GiftChip } from "../gift-chip";
import { TakeChip } from "../take-chip";
import { SelfConfirmedChip } from "../self-confirmed-chip";
import { ShopperRequestChip } from "../shopper-request-chip";
import { EnteredByMark } from "../entered-by-mark";
import { ClaudeChip } from "../claude-chip";
import { CardStatusMenu } from "../status-menu";
import { CardOrderIdCopy, StatusActorAvatar, baseOrderId } from "../card-order-id";
import { useDeliveredBy } from "../delivered-by-chip";
import { RefundOrderChip, RefundOfLink, OriginalRefundChip } from "../../refund-chips";
import type { OrderCardModel } from "../use-order-card-model";
import { OrderStatusIcon } from "@/lib/order-status-icons";

const RISK_STATUSES = new Set(["new", "contacted", "confirmed", "in_transit", "return_pending"]);

/**
 * Left column of the new card: who (name, Trust score and the warnings that
 * belong next to it), which order (id + who moved it), where it stands (status
 * with its how/why, source, who entered it) and when (date, time, age).
 */
export function NewCardCustomer({ m }: { m: OrderCardModel }) {
    const { ageUrgency, editable, isBlacklisted, isNew, isPinned, isReturn, language, linkedOriginalOrder, linkedRefundOrder, localSearchQuery, onCancelWithReason, onRejectWithReason, onStatusUpdate, onViewDetails, order, orderAge, orderReasonInfo, orderStatusLabel, originalOrderInfo, riskAssessment, riskLevel, scheduledState, t } = m;
    const deliveredBy = useDeliveredBy(order);
    // How or why the order got its status, said inside the status chip (Ali, round 6).
    const suffix = orderReasonInfo?.reason ?? deliveredBy?.label ?? null;
    const suffixTip = orderReasonInfo?.reason ?? deliveredBy?.tip;
    const showRisk = (riskLevel === "high" || riskLevel === "blocked" || riskLevel === "medium") && RISK_STATUSES.has(order.status);
    const scheduledOpen = scheduledState !== null && !SETTLED_STATUSES.has(order.status);
    const dateFixed = order.original_created_at && new Date(order.original_created_at).getTime() !== new Date(order.created_at).getTime();

    return (
        <div data-card-area="customer" className="flex w-[244px] flex-shrink-0 flex-col items-start gap-1.5 @min-[1260px]/new-card:w-[250px]">
            {/* Who: name, score ring, and warnings about this customer or order */}
            <div className="flex w-full min-w-0 items-center gap-2">
                {isPinned && <Pin className="h-4 w-4 flex-shrink-0 -rotate-45 text-blue-500" />}
                {isNew && !isPinned && <Sparkles className="h-4 w-4 flex-shrink-0 animate-pulse text-orange-500" />}
                <AbandonedCartBadge order={order} />
                {order.is_return && <RefundOrderChip />}
                <div
                    onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails(order);
                    }}
                    title={order.customer_name}
                    className={cn(
                        "-ml-1 min-w-0 cursor-pointer truncate rounded px-1 text-[17px] font-bold tracking-tight transition-colors hover:bg-black/5 dark:hover:bg-white/5",
                        order.is_return ? "text-rose-700 dark:text-rose-400" : "text-foreground dark:text-white",
                    )}
                >
                    {editable("customer_name", order.customer_name, <HighlightedText text={order.customer_name} query={localSearchQuery} />, undefined, true)}
                </div>
                {!riskLevel && isBlacklisted && (
                    <span className="inline-flex flex-shrink-0 items-center rounded bg-red-100 px-1.5 py-0.5 text-red-700" title={t("orders.tip.blacklisted")}>
                        <AlertTriangle className="h-3 w-3" />
                    </span>
                )}
                <span className="flex flex-shrink-0 items-center gap-1.5">
                    <OrderShield order={order} />
                    {showRisk && <RiskBadge level={riskLevel} assessment={riskAssessment} customerPhone={order.phone} showLabel={true} className="h-6" />}
                </span>
            </div>

            {/* Which order: the id people read out, and who last moved it */}
            <div className={cn("flex items-center gap-1.5 font-mono", isReturn ? "text-red-600" : "text-muted")}>
                {isReturn && <span aria-hidden="true">↩</span>}
                <CardOrderIdCopy orderId={order.order_id} displayId={baseOrderId(order.order_id)} query={localSearchQuery} />
                <StatusActorAvatar m={m} />
                {/* The previous order sits right above «طلبين» (Ali, round 12). */}
                <PreviousOrderChip m={m} />
                {order.is_test && (
                    <span
                        data-guide="practice-stamp"
                        className="flex -rotate-3 items-center gap-1 rounded border-2 border-dashed border-purple-500 px-1.5 py-0 text-[11px] font-bold text-purple-700 dark:border-purple-400 dark:text-purple-300"
                    >
                        <FlaskConical className="h-3 w-3" />
                        {t("orders.card.practiceStamp")}
                    </span>
                )}
            </div>

            {/* Where it stands: status (+ how/why), source, who entered it, and the rare order marks */}
            <div className="flex max-w-full flex-wrap items-center gap-1.5">
                <CardStatusMenu order={order} onStatusUpdate={onStatusUpdate} onCancelWithReason={onCancelWithReason} onRejectWithReason={onRejectWithReason}>
                    <span
                        data-status={isReturn ? "return" : order.status}
                        title={suffixTip}
                        className={cn(
                            "inline-flex h-7 max-w-[130px] items-center gap-1 rounded-full px-2.5 text-[12px] font-bold @min-[1260px]/new-card:max-w-[210px]",
                            getStatusBadgeStyle(order.status),
                            isReturn && "border border-rose-200 bg-rose-100 text-rose-700",
                        )}
                    >
                        <OrderStatusIcon status={order.status} isReturn={isReturn} />
                        <span className="flex-shrink-0">{orderStatusLabel(order.status, isReturn)}</span>
                        {suffix && (
                            <span data-status-why="" className="min-w-0 truncate font-medium opacity-75">
                                <span aria-hidden="true">· </span>
                                <bdi>{suffix}</bdi>
                            </span>
                        )}
                    </span>
                </CardStatusMenu>
                <SourceBadge source={order.source} />
                {/* How many orders this customer has, right of the source (Ali, round 12). */}
                <CustomerOrdersChip m={m} />
                <ClaudeChip createdVia={order.created_via} iconOnly />
                <EnteredByMark enteredBy={order.entered_by} source={order.source} />
                <GiftChip isGift={order.is_gift} />
                <TakeChip kind={order.take_kind} />
                <SelfConfirmedChip order={order} />
                <ShopperRequestChip request={order.shopper_request} />
                {order.is_archived && (
                    <span className="inline-flex h-6 items-center gap-1 rounded-full border border-gray-300 bg-gray-200 px-2 text-[11px] font-bold text-gray-700">
                        <ArchiveIcon className="h-3 w-3" />
                        {t("orders.card.archived")}
                    </span>
                )}
                {!isReturn && (
                    <OriginalRefundChip refundStatus={order.refund_status} onOpen={linkedRefundOrder ? () => onViewDetails(linkedRefundOrder) : undefined} />
                )}
                {isReturn && originalOrderInfo && (
                    <RefundOfLink
                        original={{ order_id: originalOrderInfo.originalOrderId }}
                        onOpen={linkedOriginalOrder ? () => onViewDetails(linkedOriginalOrder) : undefined}
                    />
                )}
            </div>

            {/* When: date, time and how long ago, together (needed for old orders) */}
            <div className="flex items-center gap-2 text-xs">
                {scheduledOpen ? (
                    // A scheduled order: the date and time sit in a soft blue pill, so
                    // the eye catches that this one is parked for a day (Ali, round 9).
                    <span
                        data-scheduled-when=""
                        className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-px ring-1 ring-blue-200/80 dark:bg-blue-400/10 dark:ring-blue-400/25"
                    >
                        <CalendarClock className="h-3 w-3 text-blue-500 dark:text-blue-300" aria-hidden="true" />
                        <span className="font-semibold text-blue-800 dark:text-blue-100">{formatShortDate(order.created_at)}</span>
                        <span className="font-mono text-blue-600/80 dark:text-blue-200/80">{formatTime(order.created_at, language)}</span>
                    </span>
                ) : (
                    <>
                        <span className="font-semibold text-foreground/80">{formatShortDate(order.created_at)}</span>
                        <span className="font-mono text-muted">{formatTime(order.created_at, language)}</span>
                    </>
                )}
                <span
                    data-age={ageUrgency}
                    className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                        ageUrgency === "fresh" && "bg-green-100 text-green-700",
                        ageUrgency === "normal" && "bg-gray-100 text-gray-600",
                        ageUrgency === "attention" && "bg-yellow-100 text-yellow-700",
                        ageUrgency === "urgent" && "animate-pulse bg-orange-100 text-orange-700",
                        ageUrgency === "stale" && "animate-pulse bg-red-100 text-red-700",
                        ageUrgency === "scheduled" && "bg-slate-100 text-slate-600",
                        ageUrgency === "none" && "bg-gray-100 text-gray-500",
                    )}
                >
                    <Clock className="h-3 w-3" />
                    {orderAge}
                </span>
                {dateFixed && order.original_created_at && (
                    <span
                        className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-700"
                        title={t("orders.ui.originalDate", { date: `${formatShortDate(order.original_created_at)} ${formatTime(order.original_created_at, language)}` })}
                    >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        {t("orderDetail.dateCorrected")}
                    </span>
                )}
            </div>
        </div>
    );
}
