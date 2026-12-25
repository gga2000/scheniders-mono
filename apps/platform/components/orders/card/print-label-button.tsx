"use client";

import { useState } from "react";
import { Loader2, Printer, PrinterCheck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/**
 * «اطبع الوصل» on a confirmed order's card, right above «للتوصيل» (Ali, 25 Dec).
 * Black until its label is printed, then quiet and marked, so the same label
 * is not printed twice by mistake; a press still prints it again.
 */
export function PrintLabelButton({ order, onPrint }: { order: Order; onPrint: (order: Order) => Promise<void> }) {
    const { t } = useLanguage();
    const [busy, setBusy] = useState(false);
    if (order.status !== "confirmed") return null;

    const printed = (order.print_count ?? 0) > 0;
    const Icon = busy ? Loader2 : printed ? PrinterCheck : Printer;
    return (
        <button
            type="button"
            data-print-label=""
            disabled={busy}
            onClick={async (e) => {
                e.stopPropagation();
                setBusy(true);
                await onPrint(order);
                setBusy(false);
            }}
            title={t(printed ? "orders.tip.printLabelAgain" : "orders.tip.printLabel")}
            className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-60",
                printed
                    ? "border-[var(--card-border)] bg-white text-muted hover:text-foreground dark:bg-transparent"
                    : "border-transparent bg-[var(--ink)] text-white hover:opacity-90 dark:bg-primary dark:text-primary-foreground",
            )}
        >
            <Icon className={cn("h-3.5 w-3.5", busy && "animate-spin")} aria-hidden="true" />
            <span>{t(printed ? "orders.card.labelPrinted" : "orders.card.printLabel")}</span>
        </button>
    );
}
