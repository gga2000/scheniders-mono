"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { splitOrderAction } from "@/app/actions/orders";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { freshAccessToken } from "@/lib/authed-fetch";
import type { Order } from "@/types/order";

const SplitOrderDialog = dynamic(() => import("@/components/orders/split-order-dialog").then((m) => ({ default: m.SplitOrderDialog })), { ssr: false });

/**
 * Settles a partial delivery on a courier statement where it is read: the
 * order's own split window, which delivers the pieces the customer kept at
 * their share of the price and opens a return for the rest.
 */
export function PartialSplitButton({ order, onSplit, className }: { order: Order; onSplit: () => void; className?: string }) {
    const { t } = useLanguage();
    const [open, setOpen] = useState(false);
    const [done, setDone] = useState(false);

    return (
        <>
            <button type="button" disabled={done} onClick={() => setOpen(true)} className={className}>
                {done ? t("orders.toast.split") : t("orders.tip.splitOrder")}
            </button>
            {open && (
                <SplitOrderDialog
                    order={order}
                    open
                    onClose={() => setOpen(false)}
                    onConfirm={async (kept, returned) => {
                        const result = await splitOrderAction(order.id, kept, returned, await freshAccessToken());
                        if (!result.success) {
                            toast.error(t("orders.toast.splitFailed"), result.error || t("orderDetail.splitError"));
                            return false;
                        }
                        setDone(true);
                        toast.success(t("orders.toast.splitDone"), t("orders.toast.splitDoneDesc"));
                        onSplit();
                        return true;
                    }}
                />
            )}
        </>
    );
}
