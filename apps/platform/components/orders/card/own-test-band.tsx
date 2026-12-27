"use client";

import { FlaskConical } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useMakeOrderReal } from "@/hooks/use-make-order-real";
import { useOwnNumberOrder } from "@/hooks/use-own-number-order";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import type { Order } from "@/types/order";
import { ShopperTile } from "../shopper-tile";

/**
 * On an order the owner placed on their own store (its card and its window):
 * why it is a test, and the one press that makes it a real one (Ali, 25 Dec).
 */
export function OwnTestBand({ order }: { order: Pick<Order, "id" | "is_test" | "guide_practice" | "source"> }) {
    if (!order.is_test || order.guide_practice || order.source !== "storefront") return null;
    return <OwnTestTile orderId={order.id} />;
}

function OwnTestTile({ orderId }: { orderId: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { can } = usePermission();
    const ownNumber = useOwnNumberOrder(orderId);
    const makeReal = useMakeOrderReal(orderId);
    // The other test order of a store: tried out of the editor, before anything is published.
    if (!ownNumber) return null;
    return (
        <div data-own-test="" onClick={(e) => e.stopPropagation()}>
            <ShopperTile
                tone="test"
                icon={FlaskConical}
                title={t("orders.ownTest.title")}
                words={<p dir={dir} className="text-left text-[13px]">{t("orders.ownTest.words")}</p>}
                action={
                    can(PERMISSIONS.EDIT_ORDERS) && (
                        <button
                            type="button"
                            disabled={makeReal.isPending}
                            onClick={() => makeReal.mutate()}
                            className="inline-flex h-11 items-center rounded-xl border border-purple-300 bg-[var(--card-bg)] px-4 text-[13px] font-bold text-foreground transition-colors hover:border-purple-500 disabled:opacity-60 @lg:h-10 dark:border-purple-400/40 dark:hover:border-purple-300"
                        >
                            {t("orders.ownTest.makeReal")}
                        </button>
                    )
                }
            />
        </div>
    );
}
