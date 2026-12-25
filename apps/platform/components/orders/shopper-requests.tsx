"use client";

import { useShopperRequests } from "@/hooks/use-shopper-requests";
import type { Order } from "@/types/order";
import { ShopperRequestItem } from "./shopper-request-item";

/** What the shopper asked for on their order page, on top of the order window. */
export function ShopperRequests({ order, onCancel }: { order: Order; onCancel?: () => void }) {
    const { data: requests = [] } = useShopperRequests(order);
    if (requests.length === 0) return null;
    return (
        <div className="flex shrink-0 flex-col gap-2" data-shopper-requests="">
            {requests.map((request) => (
                <ShopperRequestItem key={request.id} order={order} request={request} onCancel={onCancel} />
            ))}
        </div>
    );
}
