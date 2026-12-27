"use client";

import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import type { CreateOrderModel } from "./use-create-order-model";

/**
 * Beside delivery the merchant took off an order: a shop whose prices include
 * delivery stops adding it to every order it types, in one press. Only for
 * whoever may change the shop's settings; it comes back from the message or
 * from Settings > Delivery fees.
 */
export function CreateOrderDeliveryStop({ m, className }: { m: CreateOrderModel; className?: string }) {
    const { t, canStopDeliveryForAll, setShopAddsDelivery } = m;
    if (!canStopDeliveryForAll) return null;

    const save = async (adds: boolean) => {
        const { success } = await setShopAddsDelivery(adds);
        if (!success) toast.error(t("orders.stopDelivery.failed"), t("orders.stopDelivery.failedBody"));
        return success;
    };
    const stop = async () => {
        if (!(await save(false))) return;
        toast.success(t("orders.stopDelivery.done"), {
            description: t("orders.stopDelivery.doneBody"),
            action: { label: t("orders.stopDelivery.undo"), onClick: () => void save(true) },
        });
    };

    return (
        <button
            type="button"
            onClick={() => void stop()}
            data-delivery-stop=""
            className={cn("text-left font-semibold text-foreground underline underline-offset-2 hover:opacity-80", className)}
        >
            {t("orders.stopDelivery.press")}
        </button>
    );
}
