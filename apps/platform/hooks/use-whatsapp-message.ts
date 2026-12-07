"use client";

import { useQuery } from "@tanstack/react-query";
import { authedFetch } from "@/lib/authed-fetch";
import { orderMessageSchema, type OrderMessage } from "@/lib/whatsapp-message-text";
import type { StepKey } from "@/lib/orders/whatsapp-steps";

/** The store has no WhatsApp number in Settings, so nothing can be sent from it. */
export const STORE_CONTACT_MISSING = "store_contact_missing";

/**
 * One order message as the customer will read it (api/orders/whatsapp-message):
 * the wording and this order's values. The offer's percent and price are put in
 * on the page (orderMessageText), so picking them needs no new read.
 */
export function useWhatsAppMessage(orderId: string | null, templateType: StepKey, number: "first" | "second") {
    return useQuery({
        queryKey: ["orders", "whatsapp-message", orderId, templateType, number],
        enabled: !!orderId,
        staleTime: 5 * 60_000,
        retry: false,
        queryFn: async (): Promise<OrderMessage> => {
            const query = new URLSearchParams({ orderId: orderId ?? "", type: templateType, number });
            const res = await authedFetch(`/api/orders/whatsapp-message?${query}`);
            if (res.status === 409) throw new Error(STORE_CONTACT_MISSING);
            if (!res.ok) throw new Error(`whatsapp message failed: ${res.status}`);
            return orderMessageSchema.parse(await res.json());
        },
    });
}
