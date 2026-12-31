// apps/platform/hooks/use-open-notification.ts
//
// Where a notification line leads, shared by the bell and the side drawer.
// Every line leads somewhere: order lines open the order (the details window
// only renders on /orders, so it navigates there when elsewhere; the store
// survives client-side navigation, so the window opens as that page mounts).

import { useCallback, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import type { FeedNotification } from "@/hooks/use-notification-feed";
import { useChatStore } from "@/store/use-chat-store";
import { useSupportStore } from "@/store/use-support-store";
import { useOrderStore } from "@/store/use-order-store";
import { orderRepository } from "@/lib/repositories/order-repository";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/components/providers/language-provider";
import { billingNotificationPath } from "@/lib/billing/lock-routes";
import { PHOTOS_READY, READY_PHOTOS_PATH } from "@/lib/product-photos/links";
import { CUSTOM_WHATSAPP_SETTINGS_PATH } from "@/hooks/use-custom-whatsapp-templates";

/** The page a line that is not about one order opens, or null when it is about an order (or nothing). */
export function notificationPath(n: Pick<FeedNotification, "type" | "entity_type" | "entity_id" | "payload">): string | null {
    if (n.type === PHOTOS_READY) return READY_PHOTOS_PATH;
    // Prime answered a ticket: open that ticket's chat on the Prime page.
    if (n.type === "prime.ticket_reply") {
        const ticket = typeof n.payload.ticket === "number" ? n.payload.ticket : null;
        return ticket === null ? "/prime?tab=tickets" : `/prime?tab=tickets&ticket=${ticket}`;
    }
    // Wallet and billing lines open the billing page, or the pay form when they ask for money.
    const billingPath = billingNotificationPath(n);
    if (billingPath) return billingPath;
    // The shop's own wording for an order message was approved or refused: open where it is managed.
    if (n.type.startsWith("whatsapp.custom_")) return CUSTOM_WHATSAPP_SETTINGS_PATH;
    // A shopper asked about a product or did not find one: where the shop answers.
    if (n.type === "customer.question_asked" || n.type === "customer.wish_left") return "/store/questions";
    // An ad runs while its product ends: the Ads page has both ways out, order more or open the ad.
    if (n.type === "inventory.ad_low_stock") return "/ads";
    // A product ran out or low: its page, where the stock is.
    if (n.type.startsWith("inventory.") && n.entity_type === "product" && n.entity_id) {
        return `/products/${n.entity_id}/edit`;
    }
    // A wholesale shop, from its own page: the list it sent, or its account.
    if (n.type === "wholesale.asked") return "/wholesale/lists";
    if (n.type.startsWith("wholesale.") && n.entity_id) return `/wholesale/shops/${n.entity_id}`;
    // A Prime line about no single order (a delivered batch, a payment, the day) opens the Prime page.
    if (n.type.startsWith("prime.") && n.entity_type !== "order") {
        return n.type === "prime.payment" ? "/prime?tab=statements" : "/prime";
    }
    return null;
}

export function useOpenNotification(markAsRead: (id: string) => void) {
    const { open: openChat } = useChatStore();
    const openSupport = useSupportStore((s) => s.open);
    const { openOrderDetails } = useOrderStore();
    const { t } = useLanguage();
    const router = useRouter();
    const pathname = usePathname();
    const [openingId, setOpeningId] = useState<string | null>(null);

    /** Says whether the line led somewhere, so what it was tapped in can step aside. */
    const open = useCallback(
        async (n: Pick<FeedNotification, "id" | "type" | "category" | "entity_type" | "entity_id" | "payload" | "is_read">): Promise<boolean> => {
            if (!n.is_read) markAsRead(n.id);
            if (openingId) return false;

            if (n.category === "chat") {
                if (n.entity_id) openChat(n.entity_id);
                return n.entity_id !== null;
            }

            // Our support team answered or closed the merchant's chat: open it.
            if (n.category === "support") {
                openSupport();
                return true;
            }

            const path = notificationPath(n);
            if (path) {
                router.push(path);
                return true;
            }

            if (n.entity_type !== "order" || !n.entity_id) return false;
            setOpeningId(n.id);
            try {
                const order = await orderRepository.findById(n.entity_id);
                if (!order) {
                    toast.error(t("notifications.orderGone", "That order no longer exists"));
                    return false;
                }
                openOrderDetails(order);
                if (pathname !== "/orders") router.push("/orders");
                return true;
            } catch {
                toast.error(t("notifications.orderOpenFailed", "Couldn't open that order"));
                return false;
            } finally {
                setOpeningId(null);
            }
        },
        [markAsRead, openingId, openChat, openSupport, router, openOrderDetails, pathname, t],
    );

    return { open, openingId };
}
