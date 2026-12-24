"use client";

import { CreateOrderModal } from "@/components/orders/create-order-modal";
import { useOrderCrud } from "@/hooks/use-order-crud";

interface NewOrderWindowProps {
    open: boolean;
    onClose: () => void;
}

/** Home's New order window with what saves the order, in one file Home downloads after its figures. */
export function NewOrderWindow({ open, onClose }: NewOrderWindowProps) {
    // Creating an order needs no loaded book; the dashboard does not mount one.
    const { createOrder } = useOrderCrud();
    return <CreateOrderModal open={open} onClose={onClose} onCreate={createOrder} />;
}
