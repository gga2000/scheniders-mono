"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import type { ShopperRequestRow } from "@/hooks/use-shopper-requests";
import { formatOrderNamedDateTime } from "@/lib/order-format-utils";
import { SHOPPER_REQUEST_ICON } from "@/lib/orders/shopper-request-icon";
import { PERMISSIONS } from "@/lib/permissions";
import type { Order } from "@/types/order";
import { ShopperRequestAnswer } from "./shopper-request-answer";
import { ShopperRequestWords } from "./shopper-request-words";
import { ShopperTellButton } from "./shopper-tell-button";
import { ShopperTile } from "./shopper-tile";

/** One request in the order window: what the shopper asked, and its answer. */
export function ShopperRequestItem({ order, request, onCancel }: { order: Order; request: ShopperRequestRow; onCancel?: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { can } = usePermission();
    const open = request.status === "open";
    return (
        <section data-shopper-request={request.kind}>
            <ShopperTile
                tone={open ? "waiting" : "closed"}
                icon={SHOPPER_REQUEST_ICON[request.kind]}
                title={t(`orders.shopperRequest.title.${request.kind}`)}
                mark={
                    <>
                        {!open && <ShopperRequestStatus request={request} />}
                        <bdi dir={dir} className="text-xs tabular-nums opacity-70">{formatOrderNamedDateTime(request.created_at, language)}</bdi>
                    </>
                }
                words={
                    <>
                        <ShopperRequestWords request={request} />
                        {request.reply && <p dir="auto" className="mt-1 text-left text-xs">{t("orders.shopperRequest.youSaid", { reply: request.reply })}</p>}
                    </>
                }
                action={open ? undefined : <ShopperTellButton order={order} request={request} />}
            >
                {open && can(PERMISSIONS.EDIT_ORDERS) && <ShopperRequestAnswer order={order} request={request} onCancel={onCancel} />}
            </ShopperTile>
        </section>
    );
}

/** How the shop answered, as a small pill. */
function ShopperRequestStatus({ request }: { request: ShopperRequestRow }) {
    const { t } = useLanguage();
    return (
        <span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-[11px] font-bold text-foreground/70">
            {t(request.kind === "problem" ? "orders.shopperRequest.solved" : `orders.shopperRequest.status.${request.status}`)}
        </span>
    );
}
