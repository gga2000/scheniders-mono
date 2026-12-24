"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { HighlightedText } from "@scheniders/ui/highlighted-text";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { getDisplayOrderId, isSystemActor } from "@/lib/order-format-utils";
import { Bot, Cog } from "lucide-react";
import type { OrderCardModel } from "./use-order-card-model";

/**
 * The number people read on a card: LF-5457-178 and CLN-LF-5457-… show 5457,
 * RTN-123-1 shows 123; every other id (SYYMMDD###, plain numbers) as stored.
 */
export function baseOrderId(orderId: string): string {
    const lf = orderId.match(/LF-(\d+)-\d+$/);
    if (lf) return lf[1];
    if (orderId.startsWith("CLN-LF-")) return orderId.match(/CLN-LF-(\d+)/)?.[1] ?? orderId;
    if (orderId.startsWith("RTN-")) return orderId.match(/RTN-(\d+)/)?.[1] ?? orderId;
    return orderId;
}

/** The bordered order-id chip of the full card; a click copies the full id. */
export function CardOrderIdCopy({ orderId, displayId, query }: { orderId: string; displayId: string; query: string }) {
    const { t } = useLanguage();
    return (
        <div className="flex items-center gap-1.5">
            {orderId?.startsWith('CHK-') && (
                <span className="px-2 py-0.5 rounded-md bg-[var(--background)] border border-[var(--card-border)] text-sm font-bold text-foreground dark:bg-black/20 dark:border-[#333] dark:text-[#00E5FF]">
                    CHK
                </span>
            )}
            <span
                className="px-2 py-0.5 rounded-md bg-[var(--background)] border border-[var(--card-border)] text-sm font-bold text-foreground cursor-pointer hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 dark:bg-black/20 dark:border-[#333] dark:text-[#00E5FF] dark:hover:bg-[#00E5FF]/10 dark:hover:text-[#00FFFF] dark:hover:border-[#00FFFF]/30 transition-colors"
                onClick={async (e) => {
                    e.stopPropagation();
                    // Copy order ID to clipboard
                    try {
                        await navigator.clipboard.writeText(orderId);
                    } catch {
                        toast.error(t("orders.toast.copyFailed"));
                    }
                }}
                title={t("orders.card.clickToCopy")}
            >
                {!orderId?.startsWith('CHK-') && "#"}
                <HighlightedText text={getDisplayOrderId(displayId)} query={query} />
            </span>
        </div>
    );
}

/** Who last moved the order: the system cog, the bot, a photo or an initial. */
export function StatusActorAvatar({ m }: { m: Pick<OrderCardModel, "order" | "statusAvatarUrl" | "markImageFailed" | "t"> }) {
    const { order, statusAvatarUrl, markImageFailed, t } = m;
    return (
        <>
                    {order.last_status_changed_by_name && (
                <div
                    className="flex items-center -ml-0.5 transition-transform hover:scale-110"
                    title={isSystemActor(order.last_status_changed_by_name)
                        ? t("orders.card.systemActorTip")
                        : t("orders.card.lastUpdatedBy", { name: order.last_status_changed_by_name })}
                >
                    {isSystemActor(order.last_status_changed_by_name) ? (
                        <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shadow-sm">
                            <Cog className="w-3 h-3" />
                        </div>
                    ) : order.last_status_changed_by_avatar === 'bot' ? (
                        <div className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 shadow-sm">
                            <Bot className="w-3 h-3" />
                        </div>
                    ) : statusAvatarUrl ? (
                        <ThumbImg
                            size={20}
                            src={statusAvatarUrl}
                            alt={order.last_status_changed_by_name}
                            onError={() => markImageFailed(statusAvatarUrl)}
                            className="w-5 h-5 rounded-full border border-[var(--card-border)] bg-[var(--background)] object-cover shadow-sm"
                        />
                    ) : (
                        <div className="w-5 h-5 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-700 text-[11px] font-bold shadow-sm">
                            {order.last_status_changed_by_name.charAt(0).toUpperCase()}
                        </div>
                    )}
                </div>
            )}
        </>
    );
}
