"use client";

import { OrderPlacementBadge } from "@/components/orders/order-placement-badge";
import { AbandonedCartAccent } from "@/components/orders/abandoned-cart-accent";
import React, { memo } from "react";
import { Order } from "@/lib/supabase";
import { formatIQD } from "@/lib/utils";
import { formatShortDate, formatTime, formatScheduledDate, getOrderAge, getScheduledState, isScheduledToday, getItemsDisplay, getStatusBadgeStyle, getDisplayOrderId, getGovernorateCode, getFullAddress, getDropdownItemStyle, getStatusColor } from "@/lib/order-format-utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ALL_ORDER_STATUSES } from "@/lib/schemas";
import { validatePhoneDetailed, formatPhoneGrouped } from "@/lib/order-utils";
import { generateWhatsAppLink } from "@/lib/utils";
import { MapPin, MessageCircle, Phone, CheckCircle, Truck, Clock, Calendar, AlertTriangle, Copy, ShieldAlert, Package, Bell, Gift, FlaskConical, ChevronDown } from "lucide-react";
import { REMINDER_DELAY_HOURS, DISCOUNT_DELAY_HOURS } from "@/lib/follow-up-window";
import { cn, getStatusLabel } from "@/lib/utils";
import { RiskBadge } from "@/components/orders/risk-badge";
import { DiscountBadge } from "@/components/orders/discount-badge";
import { GeminiBadge } from "@/components/orders/gemini-badge";
import { AdChannelBadge } from "@/components/orders/ad-channel-badge";
import { useStatusLabel } from "@/hooks/use-status-label";
import { DuplicateAlertBanner } from "@/components/orders/duplicate-alert-banner";
import type { DuplicateWindowAlert } from "@/lib/duplicate-window";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@scheniders/ui/dropdown-menu";
import { RefundOrderChip, OriginalRefundChip } from "@/components/orders/refund-chips";
import { SelfConfirmedChip } from "@/components/orders/card/self-confirmed-chip";
import { ShopperBand } from "@/components/orders/card/shopper-band";
import { NeedsYouRing } from "@/components/orders/card/needs-you-ring";
import { CourierNameChip } from "@/components/orders/card/courier-name-chip";
import { guideConfirmTarget } from "@/lib/merchant-guide/first-order";
import { orderListTotal } from "@/lib/order-money";
import { deliveryNote } from "@/lib/orders/delivery-note";
import { DeliveryNoteLine } from "@/components/orders/card/delivery-note-line";
import { OrderStatusIcon } from "@/lib/order-status-icons";

interface MobileOrderCardProps {
    order: Order;
    onViewDetails: (order: Order) => void;
    onStatusUpdate: (id: string, status: Order["status"]) => void;
    // Let the parent handle swipe actions if needed
    onSwipeRight?: (order: Order) => void;
    onSwipeLeft?: (order: Order) => void;
    // Optional metrics
    riskLevel?: string;
    riskAssessment?: unknown;
    customerOrderCount?: number;
    hasDuplicates?: boolean;
    /** A 48h twin with money at risk — see lib/duplicate-window. */
    duplicateAlert?: DuplicateWindowAlert;
    archivedOrderCount?: number;
    onOpenTemplatePanel?: (order: Order) => void;
    /** The shop normally charges delivery: an order without a fee says «توصيل مجاني». */
    shopChargesDelivery?: boolean;
}

export const MobileOrderCard = memo(function MobileOrderCard({
    order,
    onViewDetails,
    onStatusUpdate,
    riskLevel,
    riskAssessment,
    customerOrderCount = 1,
    hasDuplicates = false,
    duplicateAlert,
    archivedOrderCount = 0,
    onOpenTemplatePanel,
    shopChargesDelivery = false,
}: MobileOrderCardProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const orderStatusLabel = useStatusLabel();
    const isReturn = order.is_return;
    const listTotal = orderListTotal(order);
    const discountAmount = isReturn ? 0 : Math.max(0, Math.round(Number(order.discount_amount) || 0));
    const items = getItemsDisplay(order.items || []);
    const itemsText = items.length > 0
        ? items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(", ")
        : t("orders.mobile.noItems");

    const isValidPhone = validatePhoneDetailed(order.phone).isValid;
    const phone2 = order.secondary_phone;
    const isValidPhone2 = phone2 ? validatePhoneDetailed(phone2).isValid : false;
    const governorateCode = getGovernorateCode(order);
    const fullAddress = getFullAddress(order.city, order.address_details);
    const orderAge = getOrderAge(order.created_at, language);
    const scheduledState = getScheduledState(order.scheduled_date);

    // If not explicitly passed, try to extract from order object if available
    const resolvedRiskLevel = riskLevel || order.risk_data?.level;
    const totalOrders = customerOrderCount + archivedOrderCount;
    const hasManyOrders = totalOrders > 1 || hasDuplicates;

    // Time-based follow-up cue logic
    const contactCount = order.contact_count || 0;
     
    const hoursSinceCreated = order.created_at
        ? (Date.now() - new Date(order.created_at).getTime()) / 3600000
        : 0;
     

    // Determine which follow-up cue to show
    const isContacted = order.status === "contacted" && !order.self_confirmed_at;
    const needsDiscount = isContacted && hoursSinceCreated >= DISCOUNT_DELAY_HOURS;
    const needsReminder = isContacted && !needsDiscount && hoursSinceCreated >= REMINDER_DELAY_HOURS;
    const needsFollowUp = needsReminder || needsDiscount;

    // Source badge
    const renderSourceBadge = () => {
        if (!order.source) return null;
        if (order.source === "whatsapp") {
            return (
                <span className="inline-flex h-6 items-center gap-1 px-1.5 text-[12px] font-semibold rounded-md bg-green-100 text-green-700">
                    <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="#25D366">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                    </svg>
                    WhatsApp
                </span>
            );
        } else if (order.source === "lightfunnels") {
            return (
                <span className="inline-flex h-6 items-center gap-1.5 px-1.5 text-[12px] font-semibold rounded-md bg-linear-to-r from-pink-50 via-purple-50 to-blue-50 text-purple-700 border border-purple-200">
                    <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none">
                        <path d="M3 21L9 3L15 15L21 3" stroke="url(#lf-gradient-mobile)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        <defs>
                            <linearGradient id="lf-gradient-mobile" x1="3" y1="12" x2="21" y2="12" gradientUnits="userSpaceOnUse">
                                <stop stopColor="#EC4899" />
                                <stop offset="0.5" stopColor="#8B5CF6" />
                                <stop offset="1" stopColor="#3B82F6" />
                            </linearGradient>
                        </defs>
                    </svg>
                    LightFunnels
                </span>
            );
        }
        return (
            <span className="inline-flex h-6 items-center gap-1.5 px-1.5 text-[12px] font-semibold rounded-md bg-gray-100 text-gray-600">
                {order.source}
            </span>
        );
    };


    const getStatusIcon = (status: Order["status"]) => <OrderStatusIcon status={status} />;

    const openWhatsApp = (number: string) => {
        if (onOpenTemplatePanel) {
            onOpenTemplatePanel(order);
            return;
        }
        try {
            const greeting = t("orders.whatsapp.greeting").replace("{name}", order.customer_name ?? "").replace("{orderId}", String(order.order_id));
            window.open(generateWhatsAppLink(number, greeting), "_blank");
        } catch (error) {
            console.error("WhatsApp error", error);
        }
    };
    const roundAction = "relative grid h-12 w-12 shrink-0 place-items-center rounded-full active:scale-95";

    return (
        <article dir={dir} className="relative flex flex-col gap-2.5 overflow-hidden rounded-[26px] bg-(--card-bg) px-4 pb-3 pt-3.5 ps-5">
            {order.shopper_request && <NeedsYouRing />}
            {/* Status colour down the reading edge; pulses when a follow-up is due. */}
            <div
                className={cn(
                    "absolute inset-y-0 start-0 w-1.5 overflow-hidden",
                    needsDiscount ? "animate-pulse bg-red-500" : needsReminder ? "animate-pulse bg-amber-500" : getStatusColor(order.status, isReturn),
                )}
            >
                {!needsDiscount && !needsReminder && <AbandonedCartAccent order={order} orientation="vertical" />}
            </div>

            <div className="flex cursor-pointer flex-col gap-1.5" onClick={() => onViewDetails(order)}>
                {/* Who, and where the order stands */}
                <div className="flex items-center gap-3">
                    <h3 className="min-w-0 flex-1 truncate text-[19px] font-bold leading-tight text-foreground">{order.customer_name}</h3>
                    <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    // The setup guide lights this on a practice order still to confirm.
                                    data-guide={guideConfirmTarget(order) ? "practice-confirm" : undefined}
                                    className={cn(
                                        "inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold outline-none active:scale-95",
                                        getStatusBadgeStyle(order.status),
                                        isReturn && "bg-rose-100 text-rose-700",
                                    )}
                                >
                                    {getStatusIcon(order.status)}
                                    {orderStatusLabel(order.status, order.is_return || false) || order.status.replace("_", " ")}
                                    <ChevronDown className="h-4 w-4 opacity-60" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="z-50 w-[220px] space-y-1 rounded-2xl border-(--card-border) bg-(--card-bg) p-2 shadow-xl">
                                <div className="mb-1 px-2 py-1 text-[13px] font-semibold text-muted">{t("phone.orders.changeStatus")}</div>
                                {ALL_ORDER_STATUSES.map((status) => (
                                    <DropdownMenuItem
                                        key={status}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onStatusUpdate(order.id, status);
                                        }}
                                        className={cn(
                                            "flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-3 text-[14px] font-bold outline-none",
                                            getDropdownItemStyle(status),
                                            order.status === status && "ring-2 ring-black/10 dark:ring-white/10",
                                        )}
                                    >
                                        {getStatusIcon(status)}
                                        {orderStatusLabel(status, order.is_return || false) || status.replace("_", " ")}
                                        {order.status === status && <CheckCircle className="ms-auto h-4 w-4 opacity-70" />}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>

                {/* What they ordered */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-medium text-foreground">
                    {items.length === 0 && <span className="text-muted-foreground">{t("orders.mobile.noItems")}</span>}
                    {items.map((item, index) => (
                        <span key={index} className="inline-flex min-w-0 items-center gap-1.5">
                            <span className="line-clamp-1">{item.name}</span>
                            {item.quantity > 1 && <bdi className="rounded-md bg-foreground px-1.5 text-[13px] font-bold leading-5 text-background tabular-nums">×{item.quantity}</bdi>}
                            {item.is_ai_extracted && <GeminiBadge size="xs" />}
                            {item.is_open_box && <span className="rounded-md bg-amber-100 px-1.5 text-[12px] font-bold leading-5 text-amber-700">{t("phone.orders.openBox")}</span>}
                            {index < items.length - 1 && <span aria-hidden className="text-muted-foreground/50">·</span>}
                        </span>
                    ))}
                </div>

                {/* Where it goes, and how to reach them */}
                {fullAddress && (
                    <div className="flex items-start gap-1.5 text-[14px] leading-snug text-muted-foreground">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                        <span className="line-clamp-2 min-w-0 wrap-break-word">{fullAddress}</span>
                        {governorateCode && <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 text-[12px] font-bold leading-5 text-emerald-800">{governorateCode}</span>}
                    </div>
                )}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted-foreground">
                    {order.phone && <bdi dir="ltr" className={cn("tabular-nums", !isValidPhone && "text-red-500/70 line-through")}>{formatPhoneGrouped(order.phone)}</bdi>}
                    {phone2 && <bdi dir="ltr" className={cn("tabular-nums", !isValidPhone2 && "text-red-500/70 line-through")}>{formatPhoneGrouped(phone2)}</bdi>}
                    <span aria-hidden className="text-muted-foreground/40">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                        <Clock className="h-3.5 w-3.5" />
                        {orderAge}
                    </span>
                                        <bdi className="tabular-nums">{formatShortDate(order.created_at)} {formatTime(order.created_at, language)}</bdi>
                    <bdi className="font-mono tabular-nums">{order.order_id?.startsWith("CHK-") ? "CHK " : "#"}{getDisplayOrderId(order.order_id)}</bdi>
                </div>

                {/* Only what applies to this order */}
                <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
                    <OrderPlacementBadge order={order} />
                    {/* `source` names the system; this names the ad network. */}
                    <AdChannelBadge attribution={order.attribution} channel={order.ad_channel} compact />
                    {order.source !== "manual" && renderSourceBadge()}
                    {order.delivery_company === "waseet" && (
                        <span className="inline-flex h-6 items-center gap-1 rounded-md border border-cyan-200 bg-cyan-100 px-1.5 text-[12px] font-bold text-cyan-700">
                            <Truck className="h-3 w-3" />
                            {t("phone.orders.waseet")}
                        </span>
                    )}
                    <CourierNameChip order={order} size="mobile" />
                    {scheduledState && (
                        <span
                            className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2 text-[12px] font-bold", scheduledState === "future" ? "bg-blue-100 text-blue-700" : "bg-blue-50 text-blue-600")}
                            title={t("orderDetail.scheduledFor")}
                        >
                            <Calendar className="h-3 w-3" />
                            {isScheduledToday(order.scheduled_date) ? t("orderDetail.scheduledToday") : formatScheduledDate(order.scheduled_date, language)}
                        </span>
                    )}
                    {/* A practice order: never counts for fees, the trial or stats. */}
                    {order.is_test && (
                        <span className="inline-flex h-6 -rotate-3 items-center gap-1 rounded border-2 border-dashed border-purple-500 px-1.5 text-[12px] font-bold text-purple-700 dark:border-purple-400 dark:text-purple-300">
                            <FlaskConical className="h-3 w-3" aria-hidden="true" />
                            {t("orders.card.practiceStamp")}
                        </span>
                    )}
                    {/* The shopper confirmed it on their own page */}
                    {order.self_confirmed_at && <SelfConfirmedChip order={order} />}
                    {isReturn ? <RefundOrderChip /> : order.refund_status && order.refund_status !== "none" && order.refund_status !== "failed" ? <OriginalRefundChip refundStatus={order.refund_status} /> : null}
                    {resolvedRiskLevel && resolvedRiskLevel !== "low" && (
                        <span className="inline-flex h-6 items-center gap-1 rounded-md border border-red-200 bg-red-100/80 px-1.5 text-[12px] font-bold text-red-700">
                            <ShieldAlert className="h-3 w-3" />
                            {resolvedRiskLevel} risk
                        </span>
                    )}
                    {duplicateAlert && <DuplicateAlertBanner alert={duplicateAlert} order={order} compact />}
                    {hasManyOrders && (
                        <span className="inline-flex h-6 items-center gap-1 rounded-md border border-orange-200 bg-orange-100 px-1.5 text-[12px] font-bold text-orange-700">
                            <Copy className="h-3 w-3" />
                            {totalOrders > 1 ? `${totalOrders} Orders` : "Duplicate"}
                        </span>
                    )}
                    {needsFollowUp && (
                        <span className={cn("inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[12px] font-bold", needsDiscount ? "border-red-300 bg-red-50 text-red-700" : "border-amber-300 bg-amber-50 text-amber-700")}>
                            {needsDiscount ? <Gift className="h-3 w-3" /> : <Bell className="h-3 w-3" />}
                            {t(needsDiscount ? "orders.card.followUpDiscount" : "orders.card.followUpReminder", { count: Math.floor(hoursSinceCreated) })}
                        </span>
                    )}
                </div>
            </div>

            {/* What the customer pays (delivery included, lib/order-money), and the two ways to reach them */}
            <div className="flex items-center justify-between gap-3 border-t border-(--card-border)/50 pt-2.5">
                <div className="min-w-0">
                    {order.payment_status === "paid" || order.payment_status === "prepaid" ? (
                        <span className="text-[20px] font-extrabold text-emerald-600">{t("orders.card.paid")}</span>
                    ) : (
                        <>
                            {discountAmount > 0 && (
                                <div className="flex items-center gap-2">
                                    <bdi className="text-[13px] text-muted-foreground line-through decoration-red-400 decoration-2 tabular-nums">{formatIQD(listTotal + discountAmount)}</bdi>
                                    <DiscountBadge price={Number(order.price)} discountAmount={discountAmount} />
                                </div>
                            )}
                            <bdi className={cn("block text-[22px] font-extrabold leading-tight tracking-tight tabular-nums", isReturn ? "text-red-600" : "text-foreground")}>{formatIQD(listTotal)}</bdi>
                            <DeliveryNoteLine note={deliveryNote(order, shopChargesDelivery)} className="text-[12px]" />
                        </>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {phone2 && (
                        <button
                            type="button"
                            onClick={() => openWhatsApp(phone2)}
                            disabled={!isValidPhone2}
                            className={cn(roundAction, isValidPhone2 ? "bg-foreground/[0.07] text-foreground" : "cursor-not-allowed bg-foreground/[0.04] text-muted-foreground/50")}
                            aria-label={t("orders.mobile.waSecond")}
                        >
                            <MessageCircle className="h-5 w-5" />
                        </button>
                    )}
                    {isValidPhone && (
                        <a href={`tel:${order.phone}`} className={cn(roundAction, "bg-foreground/[0.07] text-foreground")} aria-label={t("phone.orders.call")}>
                            <Phone className="h-5 w-5" />
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={() => openWhatsApp(order.phone)}
                        disabled={!isValidPhone}
                        className={cn(
                            roundAction,
                            isValidPhone ? "bg-[#1d1715] text-white" : "cursor-not-allowed bg-foreground/[0.04] text-muted-foreground/50",
                            needsFollowUp && isValidPhone && "ring-2 ring-amber-400 ring-offset-2 ring-offset-(--card-bg)",
                        )}
                        aria-label={t("orders.mobile.waFirst")}
                    >
                        <MessageCircle className="h-5 w-5" />
                        {contactCount > 0 && (
                            <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border border-gray-200 bg-white px-1 text-[11px] font-bold leading-none text-gray-800 tabular-nums">
                                {contactCount}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* What the shopper asked or changed on their own page */}
            <div className="flex flex-col gap-2 empty:hidden">
                <ShopperBand order={order} onOpen={() => onViewDetails(order)} />
            </div>
        </article>
    );
});

MobileOrderCard.displayName = "MobileOrderCard";
