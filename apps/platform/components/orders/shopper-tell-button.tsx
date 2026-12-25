"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useOrderPageUrl } from "@/hooks/use-order-page-url";
import { usePermission } from "@/hooks/use-permission";
import type { ShopperRequestRow } from "@/hooks/use-shopper-requests";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { PERMISSIONS } from "@/lib/permissions";
import type { Order } from "@/types/order";

/** The answer in the shopper's own WhatsApp, with their page under it. */
export function ShopperTellButton({ order, request }: { order: Order; request: ShopperRequestRow }) {
    const { t } = useLanguage();
    const { can } = usePermission();
    const pageUrl = useOrderPageUrl();
    const [busy, setBusy] = useState(false);
    if (!order.phone || !can(PERMISSIONS.EDIT_ORDERS)) return null;

    const tell = async () => {
        setBusy(true);
        const url = await pageUrl(order.id);
        setBusy(false);
        if (!url) {
            toast.error(t("orders.pageLink.failed"));
            return;
        }
        const said = request.reply || t(`orders.shopperRequest.waAnswer.${request.kind === "problem" ? "solved" : request.status}`);
        openWhatsAppChat(order.phone, t("orders.shopperRequest.waMessage", { order: order.order_id, answer: said, url }), t);
    };
    return (
        <button
            type="button"
            disabled={busy}
            onClick={() => void tell()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-green-300 bg-green-100 px-3 text-[13px] font-bold text-green-900 transition-colors hover:bg-green-200 disabled:opacity-50 dark:border-green-400/30 dark:bg-green-400/15 dark:text-green-100 dark:hover:bg-green-400/25"
        >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {t("orders.shopperRequest.waSend")}
        </button>
    );
}
