"use client";

import { OrderCard } from "@/components/orders/order-card";
import { OrdersContext, type OrdersContextType } from "@/components/providers/orders-provider";
import type { Order } from "@/lib/supabase";
import { useOrderStore } from "@/store/use-order-store";

/** Edits from a pictured card go nowhere. */
const NO_BOOK = { updateOrder: async () => ({ success: true }) } as unknown as OrdersContextType;
const noop = (): void => undefined;

/**
 * An order drawn with the very card the Orders page uses (Ali, 16 Dec: "make
 * them accurate to what we already have"). A picture only: it cannot be
 * clicked, focused or saved.
 */
export function OrderPicture({ order }: { order: Order }) {
    // The button tray as this device's Orders page draws it (docked by default).
    const actionDock = useOrderStore((s) => s.actionDock);
    return (
        <div className="pointer-events-none select-none" aria-hidden="true" inert>
            <OrdersContext.Provider value={NO_BOOK}>
                <OrderCard order={order} loadingId={null} onStatusUpdate={noop} onViewDetails={noop} actionDock={actionDock} isVirtualized />
            </OrdersContext.Provider>
        </div>
    );
}
