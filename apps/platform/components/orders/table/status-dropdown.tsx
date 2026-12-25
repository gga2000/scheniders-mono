"use client";

import { useRef, memo, useState, useEffect } from 'react';
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { cn } from '@/lib/utils';
import { TABLE_STATUS_OPTIONS } from './status-options';
import type { OrderStatus } from '@/lib/supabase';
import { Check, ChevronDown } from 'lucide-react';
import { getStatusBadgeStyle } from '@/lib/order-format-utils';
import { useLanguage } from '@/components/providers/language-provider';
import { getOrderStatusLabel } from '@/lib/order-status-labels';

// Custom status dropdown component (inline, replaces native <select>)
export const StatusDropdown = memo(function StatusDropdown({
    status, orderId, isReturn, updateOrderStatus, onStatusChanged
}: {
    status: OrderStatus; orderId: string; isReturn: boolean;
    updateOrderStatus: (id: string, status: OrderStatus) => Promise<unknown>;
    onStatusChanged?: (orderId: string) => void;
}) {
    const { t, language } = useLanguage();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [open]);

    if (isReturn) {
        return (
            <span data-status="return" className="w-full px-2 py-1 text-[11px] font-bold rounded-lg bg-purple-100 text-purple-700 text-center block">
                {t("refund.chip")}
            </span>
        );
    }

    return (
        <div ref={ref} className="relative w-full">
            <button
                data-status={status}
                onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
                className={cn(
                    "w-full px-2 py-1 text-[11px] font-bold rounded-lg cursor-pointer text-center transition-all flex items-center justify-center gap-1.5 whitespace-nowrap",
                    getStatusBadgeStyle(status)
                )}
            >
                <OrderStatusIcon status={status} />
                {getOrderStatusLabel(status, language)}
                <ChevronDown className={cn("w-3 h-3 transition-transform shrink-0", open && "rotate-180")} />
            </button>
            {open && (
                <div className="absolute top-full left-0 mt-1 w-36 py-1 bg-white rounded-xl shadow-xl border border-gray-100 dark:border-white/10 dark:bg-[#242320] z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    {TABLE_STATUS_OPTIONS.map((opt) => (
                        <button
                            key={opt.value}
                            onClick={async (e) => {
                                e.stopPropagation();
                                if (opt.value !== status) {
                                    await updateOrderStatus(orderId, opt.value);
                                    onStatusChanged?.(orderId);
                                }
                                setOpen(false);
                            }}
                            className={cn(
                                "w-full px-3 py-1.5 text-xs font-medium flex items-center gap-2 transition-colors text-right",
                                opt.value === status ? "bg-gray-50 font-bold dark:bg-white/10" : "hover:bg-gray-50"
                            )}
                        >
                            <OrderStatusIcon status={opt.value} className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="flex-1">{getOrderStatusLabel(opt.value, language)}</span>
                            {opt.value === status && <Check className="w-3 h-3 text-primary shrink-0" />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
});
