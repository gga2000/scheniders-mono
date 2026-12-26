"use client";

import { memo } from "react";
import { cn, formatIQD } from "@/lib/utils";
import { formatPhoneGrouped } from "@/lib/order-utils";
import type { Order } from "@/lib/supabase";
import { formatShortDate, formatTime, getStatusBadgeStyle } from "@/lib/order-format-utils";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { orderListTotal } from "@/lib/order-money";
import { Phone, MapPin, FileText, Package, Clock } from "lucide-react";
import { useStatusLabel } from "@/hooks/use-status-label";
import { useLanguage } from "@/hooks/use-language";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";

interface HoverPreviewProps {
    order: Order;
    position: { top: number; left: number };
}

export const RowHoverPreview = memo(function RowHoverPreview({ order, position }: HoverPreviewProps) {
    const orderStatusLabel = useStatusLabel();
    const { language } = useLanguage();
    const items = mergeOrderItems(order.items);
    const notes = order.notes?.trim();

    return (
        <div
            className="fixed z-[60] w-72 bg-white/95 dark:bg-[#2d2c29] backdrop-blur-xl border border-gray-200 dark:border-[#3a3833] rounded-xl shadow-2xl p-3.5 animate-in fade-in zoom-in-95 duration-150 pointer-events-none"
            style={{ top: position.top, left: position.left }}
        >
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-foreground">{order.customer_name}</span>
                <span data-status={order.status} className={cn("inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-full", getStatusBadgeStyle(order.status))}>
                    <OrderStatusIcon status={order.status} />
                    {orderStatusLabel(order.status)}
                </span>
            </div>

            {/* Phone */}
            <div className="flex items-center gap-1.5 text-xs text-muted mb-1.5">
                <Phone className="w-3 h-3" />
                <span className="font-mono" dir="ltr">{formatPhoneGrouped(order.phone) || order.phone}</span>
            </div>

            {/* Address */}
            {(order.city || order.address_details) && (
                <div className="flex items-start gap-1.5 text-xs text-muted mb-1.5">
                    <MapPin className="w-3 h-3 mt-0.5 shrink-0" />
                    <span className="line-clamp-2">{[order.city, order.address_details].filter(Boolean).join(' - ')}</span>
                </div>
            )}

            {/* Products */}
            {items.length > 0 && (
                <div className="flex items-start gap-1.5 text-xs text-muted mb-1.5">
                    <Package className="w-3 h-3 mt-0.5 shrink-0" />
                    <div className="flex flex-wrap gap-1">
                        {items.map((item, i) => (
                            <span key={i} className="px-1.5 py-0.5 bg-gray-100 dark:bg-[#3a3833] rounded text-[11px] font-medium">
                                {item.name} ×{item.quantity}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Amount */}
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100 dark:border-[#3a3833]">
                <div className="flex items-center gap-1.5 text-xs text-muted">
                    <Clock className="w-3 h-3" />
                    {/* Same Baghdad day and time as the order card, whatever the browser's zone. */}
                    <span className="tabular-nums">{formatShortDate(order.created_at)} {formatTime(order.created_at, language)}</span>
                </div>
                <span className={cn("font-mono font-bold text-sm", order.is_return ? "text-red-600 dark:text-[#eb827b]" : "text-emerald-600 dark:text-[#8cd59b]")}>
                    {formatIQD(orderListTotal(order))}
                </span>
            </div>

            {/* Notes */}
            {notes && (
                <div className="flex items-start gap-1.5 text-xs text-muted mt-2 pt-2 border-t border-gray-100 dark:border-[#3a3833]">
                    <FileText className="w-3 h-3 mt-0.5 shrink-0" />
                    <span className="line-clamp-2 italic">{notes}</span>
                </div>
            )}
        </div>
    );
});
