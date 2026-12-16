"use client";

import { useEffect, useMemo, useState } from "react";
import { OrderCard } from "@/components/orders/order-card";
import { OrdersContext, type OrdersContextType } from "@/components/providers/orders-provider";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/lib/supabase";
import { useOrderStore } from "@/store/use-order-store";
import { EXAMPLE_ORDERS, examplePhotoUrl, type ExampleOrder } from "./example-data";

/** Edits from an example card go nowhere: it is a picture, not an order. */
const NO_BOOK = { updateOrder: async () => ({ success: true }) } as unknown as OrdersContextType;
const noop = (): void => undefined;
/** The second order confirms itself this long after the page opens. */
const CONFIRM_AFTER_MS = 2600;

/**
 * An example as the order the real card reads. Only the fields the card
 * shows are filled; the rest of an order row means nothing to a picture.
 */
function asOrder(ex: ExampleOrder, t: (key: string) => string, now: number, confirmed: boolean): Order {
    const name = t(`ex.photo.${ex.photo}`);
    return {
        id: ex.uuid,
        order_id: ex.id,
        customer_name: t(`ex.person.${ex.n}`),
        phone: `0770000${ex.id}`,
        city: t(`ex.city.${ex.n}`),
        address_details: t(`ex.area.${ex.n}`),
        items: [{ product_id: `example-${ex.photo}`, name, quantity: ex.quantity, price: ex.unitPrice, image_url: examplePhotoUrl(ex.photo) }],
        price: ex.unitPrice * ex.quantity,
        delivery_fee: 0,
        status: ex.n === 2 && confirmed ? "confirmed" : ex.status,
        source: ex.source,
        priority: "normal",
        payment_status: "cod",
        is_return: false,
        is_replacement: false,
        is_archived: false,
        created_at: new Date(now - ex.minutesAgo * 60_000).toISOString(),
    } as unknown as Order;
}

/**
 * The Orders page as it looks when a shop is running, drawn with the very
 * card the Orders page uses (Ali, 16 Dec: "make them accurate to what we
 * already have"). Pictures only: the cards cannot be clicked, focused or
 * saved, and their edits go to no book.
 */
export function ExampleOrders({ count = 5 }: { count?: number }) {
    const { t } = useLanguage();
    // The button tray as this device's Orders page draws it (docked by default).
    const actionDock = useOrderStore((s) => s.actionDock);
    const [now] = useState(() => Date.now());
    const [confirmed, setConfirmed] = useState(false);
    useEffect(() => {
        const id = window.setTimeout(() => setConfirmed(true), CONFIRM_AFTER_MS);
        return () => window.clearTimeout(id);
    }, []);
    const orders = useMemo(() => EXAMPLE_ORDERS.slice(0, count).map((ex) => asOrder(ex, t, now, confirmed)), [count, t, now, confirmed]);

    return (
        <div className="pointer-events-none select-none space-y-3" aria-hidden="true" inert data-testid="example-orders">
            <OrdersContext.Provider value={NO_BOOK}>
                {orders.map((order, i) => (
                    <div key={order.id} className={i === 0 ? "fr-drop" : undefined}>
                        <OrderCard order={order} loadingId={null} onStatusUpdate={noop} onViewDetails={noop} actionDock={actionDock} isVirtualized />
                    </div>
                ))}
            </OrdersContext.Provider>
        </div>
    );
}
