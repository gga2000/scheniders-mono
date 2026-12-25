"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { useShallow } from "zustand/react/shallow";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { withOrderModalBoundary } from "@/components/orders/order-modal-boundary";
import { useOrderStore } from "@/store/use-order-store";

const CreateOrderModal = withOrderModalBoundary(
    "CreateOrderModal",
    () => dynamic(
        () => import("@/components/orders/create-order-modal").then(mod => ({ default: mod.CreateOrderModal })),
        { loading: () => null, ssr: false }
    )
);

/**
 * The New order dialog of the orders pages.
 *
 * The orders layout renders it in one place for the phone page and the wide
 * page, so when the window crosses 768 px (an iPad going into Split View or
 * Slide Over, a browser window made narrower) only the page under it swaps:
 * the dialog stays open with everything typed in it. It used to sit inside
 * the wide page, which unmounted on that swap, closed the dialog and threw
 * the half-typed order away. It also gives the phone page's + button the
 * dialog it opens.
 */
export function OrdersCreateDialog() {
    const { createOrder, checkOrderIdExists, getBlacklistEntry, blacklistFailed, retryBlacklist } = useOrdersContext();
    const { isCreateModalOpen, setIsCreateModalOpen } = useOrderStore(
        useShallow((s) => ({ isCreateModalOpen: s.isCreateModalOpen, setIsCreateModalOpen: s.setIsCreateModalOpen })),
    );

    // Leaving the orders pages closes it, so it does not come back open on the
    // next visit (ARCH-6). A layout swap does not unmount this component.
    useEffect(() => () => useOrderStore.getState().setIsCreateModalOpen(false), []);

    return (
        <CreateOrderModal
            open={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
            onCreate={createOrder}
            checkOrderIdExists={checkOrderIdExists}
            getBlacklistEntry={getBlacklistEntry}
            onRetryBlacklist={blacklistFailed ? retryBlacklist : undefined}
        />
    );
}
