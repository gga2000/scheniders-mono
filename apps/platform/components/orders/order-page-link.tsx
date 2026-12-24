"use client";

import { useState } from "react";
import { Link2, MessageCircle } from "lucide-react";
import { orderPageLinkAction } from "@/app/actions/order-page-link";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { freshAccessToken } from "@/lib/authed-fetch";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { PERMISSIONS } from "@/lib/permissions";
import type { Order } from "@/types/order";
import { OW_CHIP_BTN } from "./order-window/ui";

/** The customer's own page for this order: copy its link, or send it on WhatsApp. */
export function OrderPageLink({ order }: { order: Order }) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const { can } = usePermission();
    const { data: tenant } = useTenant();
    const store = useStorefrontUrl(tenant?.slug ?? "", tenantId);
    const [busy, setBusy] = useState(false);
    if (!tenant?.slug || !can(PERMISSIONS.EDIT_ORDERS) || order.is_return || order.take_kind) return null;

    const withLink = async (send: (url: string) => Promise<void> | void) => {
        setBusy(true);
        try {
            const link = await orderPageLinkAction(order.id, await freshAccessToken());
            if (link.success) await send(`${store}${link.path}`);
            else toast.error(t("orders.pageLink.failed"));
        } catch {
            toast.error(t("orders.pageLink.failed"));
        }
        setBusy(false);
    };

    return (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--card-border)] pt-2.5" data-order-page-link="">
            <span className="mr-auto text-xs text-muted" title={t("orders.pageLink.tip")}>{t("orders.pageLink.title")}</span>
            <button
                type="button"
                disabled={busy}
                className={OW_CHIP_BTN}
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
                <button type="button" disabled={busy} className={OW_CHIP_BTN} onClick={() => void withLink((url) => openWhatsAppChat(order.phone, t("orders.pageLink.message", { order: order.order_id, url }), t))}>
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("orders.pageLink.send")}
                </button>
            )}
        </div>
    );
}
