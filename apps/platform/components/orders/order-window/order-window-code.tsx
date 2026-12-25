"use client";

import { TicketPercent } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useOrderCodeMark } from "@/hooks/use-order-code-marks";
import { markName } from "@/lib/orders/code-marks";
import { commissionLine } from "@/lib/orders/code-mark-line";

/** Under the order's source: the code or link it came with, whose it is, and what the creator gets. */
export function OrderWindowCode({ orderId }: { orderId: string }) {
    const { t } = useLanguage();
    const mark = useOrderCodeMark(orderId);
    if (!mark) return null;
    const commission = commissionLine(mark, t);
    return (
        <div data-testid="order-window-code" className="flex items-center gap-2.5 border-t border-[var(--card-border)] px-[18px] py-3">
            <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#EFFF00] text-[#121212]">
                <TicketPercent className="h-[18px] w-[18px]" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                <span className="flex min-w-0 max-w-full items-center gap-2 text-[13.5px] font-bold text-foreground">
                    <bdi className="min-w-0 truncate">{markName(mark)}</bdi>
                    {mark.partner_name && <bdi className="min-w-0 truncate font-semibold text-muted">{mark.partner_name}</bdi>}
                </span>
                {commission && <bdi className="text-xs text-muted">{commission}</bdi>}
            </div>
        </div>
    );
}
