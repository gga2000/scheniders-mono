"use client";

import { useState } from "react";
import { Link2, MessageCircle } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useOrderPageUrl } from "@/hooks/use-order-page-url";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { OW_CHIP_BTN } from "./order-window/ui";

/** The customer's own page for this order: copy its link, or send it on WhatsApp. */
export function OrderPageLink({ order }: { order: Order }) {
    const { t } = useLanguage();
    const { can } = usePermission();
    const { data: tenant } = useTenant();
    const pageUrl = useOrderPageUrl();
    const [busy, setBusy] = useState(false);
    if (!tenant?.slug || !can(PERMISSIONS.EDIT_ORDERS) || order.is_return || order.take_kind) return null;

    const withLink = async (send: (url: string) => Promise<void> | void) => {
        setBusy(true);
        const url = await pageUrl(order.id);
        if (url) await send(url);
        else toast.error(t("orders.pageLink.failed"));
        setBusy(false);
    };

    return (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--card-border)] pt-2.5 max-md:pt-4" data-order-page-link="">
            <span className="me-auto text-xs text-muted max-md:w-full max-md:pb-1 max-md:text-[15px]" title={t("orders.pageLink.tip")}>{t("orders.pageLink.title")}</span>
            <button
                type="button"
                disabled={busy}
                className={cn(OW_CHIP_BTN, "max-md:h-12 max-md:flex-1 max-md:justify-center")}
                onClick={() =>
                    void withLink(async (url) => {
                        await navigator.clipboard.writeText(url);
                        toast.success(t("orders.pageLink.copied"));
                    })
                }
            >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t("orders.pageLink.copy")}
            </button>
            {order.phone && (
                <button type="button" disabled={busy} className={cn(OW_CHIP_BTN, "max-md:h-12 max-md:flex-1 max-md:justify-center")} onClick={() => void withLink((url) => openWhatsAppChat(order.phone, t("orders.pageLink.message", { order: order.order_id, url }), t))}>
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("orders.pageLink.send")}
                </button>
            )}
        </div>
    );
}
