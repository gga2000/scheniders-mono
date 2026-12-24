import { MessageSquareWarning } from "lucide-react";
import { openReplyReasons } from "@/lib/orders/customer-reply-flags";
import type { Order } from "@/types/order";
import { PulseDot } from "./pulse-dot";

/**
 * What the customer pressed on WhatsApp that the order could not follow by
 * itself (cancel after it shipped, confirm after it was given up on, a discount
 * whose price needs a look, "deliver it again"). It leaves once the order moves
 * past it (lib/orders/customer-reply-flags).
 */
export function CustomerReplyFlag({ order, t, size = "card" }: {
    order: Pick<Order, "needs_attention" | "attention_reasons" | "status">;
    t: (key: string) => string;
    /** "small": beside the new card's address. "icon": the table row, words in the tip. */
    size?: "card" | "small" | "icon";
}) {
    const small = size !== "card";
    return openReplyReasons(order).map((reason) => (
        <span
            key={reason}
            data-testid="customer-reply-flag"
            title={size === "icon" ? `${t(`orders.card.attn.${reason}`)}: ${t(`orders.card.attn.${reason}.tip`)}` : t(`orders.card.attn.${reason}.tip`)}
            className={small
                ? "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2 text-[11px] font-bold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
                : "inline-flex h-7 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100 px-2.5 py-1 text-sm font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"}
        >
            {size !== "icon" && <PulseDot className="h-1.5 w-1.5 text-amber-500" />}
            <MessageSquareWarning className={small ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden="true" />
            <span className={size === "icon" ? "sr-only" : undefined}>{t(`orders.card.attn.${reason}`)}</span>
        </span>
    ));
}
