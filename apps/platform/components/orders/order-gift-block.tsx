"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gift, Printer } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { supabase } from "@/lib/supabase";
import { formatPhoneGrouped } from "@/lib/order-utils";
import { buildGiftCardHtml, giftCardSignature } from "@/lib/orders/gift-card-print";
import { printHtmlDocument } from "@/lib/print-html";
import type { Order } from "@/types/order";

/** The store's Arabic display font, so the printed card matches the store. */
function useDisplayFont(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["tenant", tenantId, "display-font"],
        enabled: enabled && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async (): Promise<string | null> => {
            const { data, error } = await supabase
                .from("tenants")
                .select("font:store_config_v2->brand_kit->typography->>display_ar")
                .eq("id", tenantId ?? "")
                .maybeSingle();
            if (error) throw error;
            const row = data as { font: string | null } | null;
            return row?.font?.trim() || null;
        },
    });
}

/** True when the order came through the gift flow (it has a receiver or a card). */
export function hasGiftDetails(order: Pick<Order, "recipient_name" | "gift_message">): boolean {
    return Boolean(order.recipient_name?.trim() || order.gift_message?.trim());
}

/**
 * The gift on the merchant's order page: the card, who sends it, who gets
 * it, who pays and whether it is a surprise, and a button that prints the
 * card. The order's own customer is the sender: every call goes to them.
 */
export function OrderGiftBlock({ order }: { order: Order }) {
    const { t } = useLanguage();
    const show = hasGiftDetails(order);
    const font = useDisplayFont(show);
    if (!show) return null;

    const message = order.gift_message?.trim() ?? "";
    const row = (label: string, value: ReactNode) => (
        <div className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
            <span className="text-muted">{label}</span>
            <span className="min-w-0 text-end font-medium text-foreground">{value}</span>
        </div>
    );

    const print = () =>
        printHtmlDocument(
            buildGiftCardHtml({
                message,
                recipientName: order.recipient_name,
                senderName: order.customer_name,
                anonymous: order.gift_anonymous === true,
                displayFont: font.data,
            }),
        );

    return (
        <div data-order-gift className="bg-[var(--background)] rounded-xl border border-[var(--card-border)] p-4">
            <div className="flex items-center justify-between gap-3 mb-3">
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Gift className="w-4 h-4 text-muted" aria-hidden="true" />
                    {t("orderDetail.gift.title")}
                </h4>
                <button
                    type="button"
                    onClick={print}
                    disabled={!message}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-[var(--card-border)]/40 disabled:opacity-50"
                >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    {t("orderDetail.gift.print")}
                </button>
            </div>
            <div className="rounded-lg border border-dashed border-[var(--card-border)] bg-white p-3 mb-3 dark:bg-transparent">
                {message ? (
                    <p dir="auto" className="whitespace-pre-line break-words text-base leading-relaxed text-foreground">
                        {message}
                    </p>
                ) : (
                    <p className="text-sm text-muted">{t("orderDetail.gift.noCard")}</p>
                )}
                <p dir="auto" className="mt-2 text-xs text-muted">
                    {giftCardSignature({ anonymous: order.gift_anonymous === true, senderName: order.customer_name })}
                </p>
            </div>
            <div className="divide-y divide-[var(--card-border)]">
                {row(t("orderDetail.gift.sender"), (
                    <>
                        <span dir="auto">{order.customer_name}</span>{" "}
                        <span dir="ltr" className="text-muted">{formatPhoneGrouped(order.phone)}</span>
                    </>
                ))}
                {order.recipient_name &&
                    row(t("orderDetail.gift.receiver"), (
                        <>
                            <span dir="auto">{order.recipient_name}</span>{" "}
                            {order.recipient_phone && <span dir="ltr" className="text-muted">{formatPhoneGrouped(order.recipient_phone)}</span>}
                        </>
                    ))}
                {order.payer &&
                    row(t("orderDetail.gift.payer"), order.payer === "sender" ? t("orderDetail.gift.payerSender") : t("orderDetail.gift.payerRecipient"))}
                {row(t("orderDetail.gift.surprise"), order.gift_surprise === false ? t("orderDetail.gift.surpriseOff") : t("orderDetail.gift.surpriseOn"))}
            </div>
        </div>
    );
}
