"use client";

import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CreateOrderModal } from "@/components/orders/create-order-modal";
import { useOrderCrud } from "@/hooks/use-order-crud";
import { DASHBOARD_KEY } from "@/lib/analytics/dashboard-metrics-read";
import type { CreateOrderInput } from "@/types/order";

interface NewOrderWindowProps {
    open: boolean;
    onClose: () => void;
}

/** Home's New order window with what saves the order, in one file Home downloads after its figures. */
export function NewOrderWindow({ open, onClose }: NewOrderWindowProps) {
    // Creating an order needs no loaded book; the dashboard does not mount one.
    const { createOrder } = useOrderCrud();
    const queryClient = useQueryClient();
    const saved = useRef(false);

    const create = async (order: CreateOrderInput) => {
        const result = await createOrder(order);
        if (result.success) saved.current = true;
        return result;
    };
    // One refresh for all the orders of this visit: many can be saved in one go.
    const close = () => {
        if (saved.current) void queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
        saved.current = false;
        onClose();
    };
    return <CreateOrderModal open={open} onClose={close} onCreate={create} />;
}
