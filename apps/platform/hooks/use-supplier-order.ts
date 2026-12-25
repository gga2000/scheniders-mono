"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { productKeys } from "@/hooks/use-products-query";
import { refreshPurchaseOrders } from "@/hooks/use-purchase-order-actions";
import { reportError } from "@/lib/report-error";
import { productRepository } from "@/lib/repositories/product-repository";
import { createPurchaseOrder, setPurchaseOrderStatus, type NewPurchaseOrder } from "@/lib/repositories/purchase-orders";
import { saveOnce } from "@/lib/save-once";

export interface SupplierOrder {
    order: Omit<NewPurchaseOrder, "tenantId">;
    /** Mark it as sent too; otherwise it stays a draft. */
    send: boolean;
    leadDays: number;
    /** Products on it that had no supplier: this one is theirs from now on. */
    unlinked: string[];
}

/**
 * Saves an order for a supplier (added to their draft when they have one),
 * marks it as sent, and remembers the supplier on its products. Once the order
 * itself is saved the call succeeds and says whether it was marked as sent, so
 * nobody presses again and orders twice.
 */
export function useSupplierOrder() {
    const client = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ order, send, leadDays, unlinked }: SupplierOrder) => {
            if (!tenantId) throw new Error("No active tenant");
            const po: NewPurchaseOrder = { ...order, tenantId };
            const saved = await saveOnce("purchase-order", po, (requestId) => createPurchaseOrder({ ...po, requestId }));
            const [sent, remembered] = await Promise.allSettled([
                send ? setPurchaseOrderStatus(saved.id, "sent") : Promise.resolve(),
                productRepository.rememberSupplier(tenantId, { name: order.supplierName, phone: order.supplierContact ?? null, leadDays }, unlinked),
            ]);
            // The order is in; the supplier is only asked for again next time.
            if (remembered.status === "rejected") reportError(remembered.reason, { tags: { area: "supplier-order" } });
            return { number: saved.poNumber, sent: send && sent.status === "fulfilled" };
        },
        onSettled: () =>
            Promise.all([refreshPurchaseOrders(client, tenantId), client.invalidateQueries({ queryKey: [...productKeys.lists(), "supplier-links", tenantId] })]),
    });
}
