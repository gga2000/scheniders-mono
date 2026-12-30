"use client";

import { useCallback } from "react";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { useWholesaleWindow } from "./window-context";

/** Opens the merchant's own WhatsApp on the shop's chat, the words already written. With no number, asks for it first. */
export function useTellShop() {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    return useCallback((shop: { id: string; name: string; phone: string | null }, words: string, onOpened?: () => void) => {
        if (shop.phone) return openWhatsAppChat(shop.phone, words, t, onOpened);
        toast.warning(t("wholesale.noPhone", { name: shop.name }));
        if (mayWrite) open({ kind: "shop", shopId: shop.id });
    }, [mayWrite, open, t]);
}
