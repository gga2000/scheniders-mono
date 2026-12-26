"use client";

import { memo, useEffect, useLayoutEffect, useRef } from "react";
import { cn, generateWhatsAppLink } from "@/lib/utils";
import { Copy, MessageCircle, ExternalLink, ChevronRight, Archive, Trash2, Phone } from "lucide-react";
import { helloByName } from "@/lib/greeting-name";
import type { Order, OrderStatus } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/components/providers/language-provider";
import { getOrderStatusLabel } from "@/lib/order-status-labels";
import { TABLE_STATUS_OPTIONS } from "./status-options";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { canMoveToTrash } from "@/lib/order-trash";


/** The least room, in px, between a menu and the edge of the window. */
const EDGE = 8;

interface ContextMenuProps {
    x: number;
    y: number;
    order: Order;
    onClose: () => void;
    onStatusChange: (orderId: string, status: OrderStatus) => Promise<unknown>;
    onOpenDetails: (order: Order) => void;
    onArchive?: (orderId: string) => void;
    onDelete?: (orderId: string) => void;
}

export const OrderContextMenu = memo(function OrderContextMenu({
    x, y, order, onClose, onStatusChange, onOpenDetails, onArchive, onDelete
}: ContextMenuProps) {
    const ref = useRef<HTMLDivElement>(null);
    const statusListRef = useRef<HTMLDivElement>(null);
    const { t, language } = useLanguage();

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onClose();
        };
        const escHandler = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("mousedown", handler);
        document.addEventListener("keydown", escHandler);
        return () => {
            document.removeEventListener("mousedown", handler);
            document.removeEventListener("keydown", escHandler);
        };
    }, [onClose]);

    // Both the menu and its status list stay on the screen. The status column is pinned to the
    // right edge, so a click beside it has no room for the list on its right.
    useLayoutEffect(() => {
        const menu = ref.current;
        const list = statusListRef.current;
        if (!menu || !list?.parentElement) return;
        const { offsetWidth: width, offsetHeight: height } = menu;
        const left = x + width > window.innerWidth ? x - width : x;
        const top = y + height > window.innerHeight ? Math.max(EDGE, y - height) : y;
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
        list.dataset.side = left + width + list.offsetWidth > window.innerWidth ? "left" : "right";
        const row = top + list.parentElement.offsetTop;
        list.style.top = `${Math.min(0, window.innerHeight - EDGE - list.offsetHeight - row)}px`;
    }, [x, y]);

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text).then(() => {
            toast.success(t("orders.toast.copied", { label }));
            onClose();
        }).catch(() => toast.error(t("orders.toast.copyFailed")));
    };

    const phone = order.phone?.replace(/^\+964/, "0").replace(/^964/, "0") || "";
    const orderId = (() => {
        const lfMatch = order.order_id?.match(/LF-(\d+)-\d+$/);
        if (lfMatch) return lfMatch[1];
        return order.order_id?.slice(-6) || "";
    })();

    return (
        <div
            ref={ref}
            style={{ position: "fixed", left: x, top: y, zIndex: 9999 }}
            className="w-52 py-1.5 bg-white/95 dark:bg-[#2d2c29] backdrop-blur-xl rounded-xl shadow-2xl border border-gray-200 dark:border-[#3a3833] animate-in fade-in zoom-in-95 duration-100"
        >
            {/* Copy actions */}
            <button
                onClick={() => copyToClipboard(phone, t("orders.ctx.phone"))}
                className="w-full px-3 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors text-gray-700 dark:text-[#e8e6e1]"
            >
                <Phone className="w-3.5 h-3.5 text-gray-400" />
                {t("orders.ctx.copyPhone")}
            </button>
            <button
                onClick={() => copyToClipboard(`#${orderId}`, t("orders.ctx.orderId"))}
                className="w-full px-3 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors text-gray-700 dark:text-[#e8e6e1]"
            >
                <Copy className="w-3.5 h-3.5 text-gray-400" />
                {t("orders.ctx.copyOrderId")}
            </button>
            {order.address_details && (
                <button
                    onClick={() => copyToClipboard(
                        [order.city, order.address_details].filter(Boolean).join(" - "),
                        t("orders.ctx.address")
                    )}
                    className="w-full px-3 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors text-gray-700 dark:text-[#e8e6e1]"
                >
                    <Copy className="w-3.5 h-3.5 text-gray-400" />
                    {t("orders.ctx.copyAddress")}
                </button>
            )}
            <button
                onClick={() => {
                    window.open(generateWhatsAppLink(order.phone ?? "", helloByName(order.customer_name)), "_blank");
                    onClose();
                }}
                className="w-full px-3 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors text-green-600 dark:text-[#8cd59b]"
            >
                <MessageCircle className="w-3.5 h-3.5" />
                {t("orders.ctx.openWhatsapp")}
            </button>

            <div className="h-px bg-gray-100 dark:bg-[#3a3833] my-1" />

            {/* Status submenu */}
            <div className="relative group/status">
                <button className="w-full px-3 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors text-gray-700 dark:text-[#e8e6e1]">
                    <div className={cn("w-2 h-2 rounded-full",
                        TABLE_STATUS_OPTIONS.find(s => s.value === order.status)?.dot || "bg-gray-400"
                    )} />
                    {t("orders.ctx.changeStatus")}
                    <ChevronRight className="w-3 h-3 ml-auto text-gray-400" />
                </button>
                {/* The gap to the menu is padding, so the mouse crosses it without the list closing. */}
                <div ref={statusListRef} className="invisible absolute left-full pl-1 data-[side=left]:left-auto data-[side=left]:right-full data-[side=left]:pl-0 data-[side=left]:pr-1 group-hover/status:visible">
                    <div className="w-40 py-1 bg-white/95 dark:bg-[#2d2c29] backdrop-blur-xl rounded-xl shadow-2xl border border-gray-200 dark:border-[#3a3833]">
                        {TABLE_STATUS_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                onClick={async () => {
                                    if (opt.value !== order.status) {
                                        await onStatusChange(order.id, opt.value);
                                    }
                                    onClose();
                                }}
                                className={cn(
                                    "w-full px-3 py-1.5 text-xs flex items-center gap-2 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors",
                                    opt.value === order.status ? "font-bold text-primary" : "text-gray-700 dark:text-[#e8e6e1]"
                                )}
                            >
                                <OrderStatusIcon status={opt.value} className="h-3.5 w-3.5 opacity-70" />
                                {getOrderStatusLabel(opt.value, language)}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#3a3833] my-1" />

            {/* Open details */}
            <button
                onClick={() => { onOpenDetails(order); onClose(); }}
                className="w-full px-3 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors text-gray-700 dark:text-[#e8e6e1]"
            >
                <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                {t("orders.ctx.openDetails")}
            </button>

            {onArchive && (
                <button
                    onClick={() => { onArchive(order.id); onClose(); }}
                    className="w-full px-3 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#3a3833] transition-colors text-gray-500 dark:text-[#b5b2aa]"
                >
                    <Archive className="w-3.5 h-3.5" />
                    {t("orders.ctx.archive")}
                </button>
            )}

            {/* A shipped order is cancelled or returned, never trashed (board O1). */}
            {onDelete && canMoveToTrash(order) && (
                <>
                    <div className="h-px bg-gray-100 dark:bg-[#3a3833] my-1" />
                    <button
                        onClick={() => {
                            onDelete(order.id);
                            onClose();
                        }}
                        className="w-full px-3 py-2 text-xs flex items-center gap-2.5 transition-colors text-red-500 dark:text-[#eb827b] hover:bg-red-50 dark:hover:bg-[#3a3833]"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t("orders.ctx.delete")}
                    </button>
                </>
            )}
        </div>
    );
});
