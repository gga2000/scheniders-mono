"use client";

import { memo } from 'react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@scheniders/ui/dropdown-menu';
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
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

    if (isReturn) {
        return (
            <span data-status="return" className="w-full px-2 py-1 text-[11px] font-bold rounded-lg bg-purple-100 text-purple-700 text-center block">
                {t("refund.chip")}
            </span>
        );
    }

    // Opens in a portal: the row clips its cells, so a menu inside it was cut off.
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                data-status={status}
                onClick={(e) => e.stopPropagation()}
                className={cn(
                    "group/status w-full px-2 py-1 text-[11px] font-bold rounded-lg cursor-pointer text-center transition-all flex items-center justify-center gap-1.5 whitespace-nowrap",
                    getStatusBadgeStyle(status)
                )}
            >
                <OrderStatusIcon status={status} />
                <span>{getOrderStatusLabel(status, language)}</span>
                <ChevronDown className="w-3 h-3 transition-transform shrink-0 group-data-[state=open]/status:rotate-180" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40" onClick={(e) => e.stopPropagation()}>
                {TABLE_STATUS_OPTIONS.map((opt) => (
                    <DropdownMenuItem
                        key={opt.value}
                        onSelect={async () => {
                            if (opt.value === status) return;
                            await updateOrderStatus(orderId, opt.value);
                            onStatusChanged?.(orderId);
                        }}
                        className={cn("cursor-pointer gap-2 py-1.5 text-xs font-medium", opt.value === status && "font-bold")}
                    >
                        <OrderStatusIcon status={opt.value} className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="flex-1">{getOrderStatusLabel(opt.value, language)}</span>
                        {opt.value === status && <Check className="w-3 h-3 text-primary shrink-0" />}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
});
