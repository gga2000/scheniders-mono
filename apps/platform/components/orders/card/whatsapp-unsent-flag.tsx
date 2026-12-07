import { AlertTriangle, MessageCircle } from "lucide-react";
import { canConfirmByHand, whatsappUnsentReason } from "@/lib/orders/whatsapp-unsent";
import type { Order } from "@/types/order";

interface WhatsAppUnsentFlagProps {
    order: Pick<Order, "needs_attention" | "attention_reasons" | "delivery_note" | "status">;
    t: (key: string) => string;
    onConfirmByHand: () => void;
    /** "small": the new card's quieter pair under the address (h-6, 11px, no pulse). */
    size?: "card" | "small";
}

/**
 * Why the order's automatic WhatsApp did not go out, and, while the order
 * still waits for the customer, «أكّد يدوياً»: the confirmation from the
 * merchant's own WhatsApp (Fermi B2). The order itself always came in.
 */
export function WhatsAppUnsentFlag({ order, t, onConfirmByHand, size = "card" }: WhatsAppUnsentFlagProps) {
    const small = size === "small";
    const reason = order.needs_attention ? whatsappUnsentReason(order.attention_reasons) : null;
    if (!reason) return null;
    const label = reason === "whatsapp_send_failed" ? t("orders.card.attn.whatsappFailed") : t(`orders.card.attn.${reason}`);

    return (
        <>
            <span
                className={small
                    ? "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2 text-[11px] font-bold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
                    : "inline-flex h-7 items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm font-bold bg-red-100 text-red-700 animate-pulse border border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20"}
                title={order.delivery_note || t("orders.card.attn.whatsappSendFailed")}
                data-testid="whatsapp-unsent"
            >
                <AlertTriangle className={small ? "w-3 h-3" : "w-3.5 h-3.5"} />
                {label}
            </span>
            {canConfirmByHand(reason, order.status) && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onConfirmByHand();
                    }}
                    title={t("orders.card.confirmByHandTip")}
                    aria-label={t("orders.card.confirmByHandTip")}
                    className={small
                        ? "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--foreground)] px-2.5 text-[11px] font-bold text-[var(--background)] transition-opacity hover:opacity-85"
                        : "inline-flex h-7 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"}
                    data-testid="whatsapp-confirm-by-hand"
                >
                    <MessageCircle className={small ? "w-3 h-3" : "w-3.5 h-3.5"} aria-hidden="true" />
                    {t("orders.card.confirmByHand")}
                </button>
            )}
        </>
    );
}
