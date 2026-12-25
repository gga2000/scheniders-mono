import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { refreshAfterPriceChange } from "@/hooks/use-products-query";
import {
    receivePurchaseOrder,
    setPurchaseOrderStatus,
    type PurchaseOrderTransition,
    type ReceivedLine,
} from "@/lib/repositories/purchase-orders";

/** Every list that shows purchase orders, after one was made or moved on. */
export const refreshPurchaseOrders = (client: QueryClient, tenantId: string | null) =>
    Promise.all([
        client.invalidateQueries({ queryKey: ["open-pos-by-supply"] }),
        client.invalidateQueries({ queryKey: ["supplies-open-pos"] }),
        client.invalidateQueries({ queryKey: ["supplier-pos", tenantId] }),
        client.invalidateQueries({ queryKey: ["draft-pos-by-supply", tenantId] }),
    ]);

/**
 * Purchase order status changes and receiving. Receiving moves stock and
 * costs, so the product list, what is read from the costs and the supply
 * histories are refreshed with the PO queries.
 */
export function usePurchaseOrderActions() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();

    const changeStatus = useMutation({
        mutationFn: (args: { poId: string; status: PurchaseOrderTransition }) =>
            setPurchaseOrderStatus(args.poId, args.status),
        onSuccess: () => refreshPurchaseOrders(queryClient, tenantId),
    });

    const receive = useMutation({
        mutationFn: (args: { poId: string; lines: ReceivedLine[]; requestId: string; productIds: string[] }) =>
            receivePurchaseOrder(args.poId, args.lines, args.requestId),
        // The stock is booked once the call returns: refresh in the background
        // (only the received products' rows) so the dialog can close at once.
        onSuccess: (_status, { productIds }) => {
            void Promise.all([
                refreshPurchaseOrders(queryClient, tenantId),
                queryClient.invalidateQueries({ queryKey: ["stock-pulse", tenantId] }),
                refreshAfterPriceChange(queryClient, tenantId, productIds),
                queryClient.invalidateQueries({ queryKey: ["supply-history"] }),
                queryClient.invalidateQueries({ queryKey: ["po-lines"] }),
                queryClient.invalidateQueries({ queryKey: ["tenant-supply-history"] }),
            ]);
        },
    });

    return { changeStatus, receive };
}
