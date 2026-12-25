"use client";

import { TicketPercent } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useOrderCodeMark } from "@/hooks/use-order-code-marks";
import { markName } from "@/lib/orders/code-marks";
import { commissionLine } from "@/lib/orders/code-mark-line";

/** The code or link the order came with, and the creator it belongs to; `short` leaves the creator to the tooltip. */
export function OrderCodeChip({ orderId, short = false, className }: { orderId: string; short?: boolean; className?: string }) {
    const { t } = useLanguage();
    const mark = useOrderCodeMark(orderId);
    if (!mark) return null;
    const name = markName(mark);
    const tip = [t(mark.kind === "link" ? "orders.code.tipLink" : "orders.code.tipCode", { name }), mark.partner_name, commissionLine(mark, t)];
    return (
        <span
            title={tip.filter(Boolean).join(" · ")}
            data-testid="order-code-chip"
            className={cn(
                "inline-flex h-6 min-w-0 max-w-[190px] items-center gap-1 rounded-full border border-dashed px-2 text-[11px] font-bold",
                "border-[#121212]/35 bg-[#EFFF00]/40 text-[#121212] dark:border-[#EFFF00]/35 dark:bg-[#EFFF00]/10 dark:text-[#EFFF00]",
                className,
            )}
        >
            <TicketPercent className="h-3 w-3 shrink-0" aria-hidden="true" />
            <bdi className="min-w-0 truncate">{name}</bdi>
            {!short && mark.partner_name && <bdi className="min-w-0 truncate font-medium opacity-70">{mark.partner_name}</bdi>}
        </span>
    );
}
