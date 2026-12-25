"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { OrderMarks } from "@/components/mobile/orders/order-marks";
import { AbandonedCartBadge } from "@/components/orders/abandoned-cart-badge";
import type { OrderDetailsView } from "@/components/orders/order-details/use-order-details-model";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { orderListTotal } from "@/lib/order-money";
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { OPEN_ORDER_PLACE, type PhoneMark } from "@/lib/orders/phone-marks";
import { cn } from "@/lib/utils";
import { BIG_DIGITS } from "./parts";

/** Who, how much and where the order stands: the ink top of an open order. */
export function OrderHero({ m, marks, onOpenStatus }: { m: OrderDetailsView; marks: readonly PhoneMark[]; onOpenStatus: () => void }) {
    const { order, t, orderStatusLabel, onStatusUpdate, isUpdatingStatus, quickActions } = m;
    const isReturn = Boolean(order.is_return);
    const tone = quickActions.find((action) => action.status === order.status);
    const payment = order.payment_status === "prepaid" ? t("orderDetail.payment.prepaidFull")
        : order.payment_status === "partial" ? t("orderDetail.payment.partialFull")
        : order.payment_status === "pending" ? t("orderDetail.pending")
        : t("orderWindow.pay.cod");

    return (
        <div className="px-5 pb-6 pt-1 text-white">
            <p dir="auto" className={cn(PHONE_DISPLAY, "text-start text-[30px] font-bold leading-[1.15] tracking-normal")}>{order.customer_name}</p>
            <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
                <p className="flex items-baseline gap-1.5">
                    <bdi dir="ltr" className={cn(BIG_DIGITS, "text-[46px] font-extrabold leading-[0.95] tracking-tight")}>{orderListTotal(order).toLocaleString("en-US")}</bdi>
                    <span className="text-[17px] font-bold text-white/70">{t("common.iqd")}</span>
                </p>
                {!isReturn && <span className="pb-0.5 text-[16px] font-semibold text-white/70">{payment}</span>}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={onOpenStatus}
                    disabled={!onStatusUpdate || isUpdatingStatus}
                    aria-label={t("phone.orders.changeStatus")}
                    data-testid="phone-order-status"
                    data-status={isReturn ? "return" : order.status}
                    className={cn("inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[16px] font-extrabold active:scale-[0.98]", tone ? cn(tone.bgColor, tone.textColor) : "bg-white text-[#1d1715]")}
                >
                    {isUpdatingStatus ? <Loader2 className="h-5 w-5 animate-spin" /> : <OrderStatusIcon status={order.status} isReturn={isReturn} className="h-5 w-5" />}
                    {orderStatusLabel(order.status, isReturn)}
                    {onStatusUpdate && <ChevronDown className="h-4 w-4 opacity-70" />}
                </button>
                <OrderMarks on="ink" marks={marks.filter(({ id }) => OPEN_ORDER_PLACE[id] === "pill")} />
                <AbandonedCartBadge order={order} withDetail className="min-h-[32px] whitespace-normal rounded-2xl bg-white px-3 py-1 text-[13px]" />
            </div>
        </div>
    );
}
