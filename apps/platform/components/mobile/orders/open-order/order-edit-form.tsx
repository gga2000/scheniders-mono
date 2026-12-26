"use client";

import type { OrderDetailsView } from "@/components/orders/order-details/use-order-details-model";
import { OrderEditBroughtBack } from "@/components/orders/order-details/order-edit-brought-back";
import { OrderWindowNotes } from "@/components/orders/order-window/order-window-notes";
import { OrderWindowProducts } from "@/components/orders/order-window/order-window-products";
import { OrderWindowRailEdit } from "@/components/orders/order-window/order-window-rail-edit";
import type { ZoomedImage } from "@/components/orders/order-window/photo-zoom";
import { OW_WINDOW_VARS } from "@/components/orders/order-window/ui";
import { cn } from "@/lib/utils";

/**
 * Editing an order on a phone: the computer window's own edit parts in one
 * column, at thumb size (their `max-md:` classes), so the two never offer
 * different things. Saving and leaving are in the dock.
 */
export function OrderEditForm({ m, onZoom }: { m: OrderDetailsView; onZoom: (image: ZoomedImage) => void }) {
    return (
        <div data-order-window="" data-testid="phone-order-edit" className={cn(OW_WINDOW_VARS, "flex flex-col gap-3 px-3 pb-14 pt-3")}>
            <OrderEditBroughtBack m={m} />
            <OrderWindowProducts m={m} onZoom={onZoom} />
            <OrderWindowRailEdit m={m} />
            <OrderWindowNotes m={m} />
        </div>
    );
}
