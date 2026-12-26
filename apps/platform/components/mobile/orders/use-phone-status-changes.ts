"use client";

import { useMemo, useState } from "react";
import { useCloseOrder } from "@/hooks/use-close-order";
import { useCommittedTwin } from "@/hooks/use-committed-twin";
import { useDuplicateDispatchGuard } from "@/hooks/use-duplicate-dispatch-guard";
import { useLanguage } from "@/hooks/use-language";
import type { StatusUpdateResult } from "@/hooks/use-order-details-state";
import type { useOrderRun } from "@/hooks/use-order-run";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useStockShortfallGuard } from "@/hooks/use-stock-shortfall-guard";
import { announceStatus } from "@/lib/orders/announce-status";
import type { Order } from "@/types/order";

type StatusWriter = (id: string, status: Order["status"], reason?: string, reasonId?: string) => Promise<StatusUpdateResult>;

interface PhoneStatusChangesOptions {
    /** Every order the page holds (heldOrders). */
    orders: Order[];
    /** The list's orders and the ones a run brings from other days (useOrderRun). */
    known: Order[];
    /** The order on screen; a link can open one that is in neither. */
    openOrder: Order | null;
    getConfirmBlockingTwin: (orderId: string) => Order | undefined;
    updateOrderStatus: StatusWriter;
    /** Lets the orders opened one after another follow each change. */
    follow: ReturnType<typeof useOrderRun>["follow"];
}

/** The order a card asks about, and which question is on screen. The order outlives the question, so a sheet keeps its words while it slides away. */
interface Asked {
    order: Order;
    question: "status" | "cancelled" | "rejected" | null;
}

/**
 * Every status change on the phone's orders page, from a card and from the
 * open order: the duplicate and stock questions the computer asks too, the
 * reasons of a cancelled or refused order, and the run that moves on with
 * each answer. Drawn by PhoneStatusDialogs.
 */
export function usePhoneStatusChanges({ orders, known, openOrder, getConfirmBlockingTwin, updateOrderStatus, follow }: PhoneStatusChangesOptions) {
    const { t } = useLanguage();
    const { products } = useProductsCrud();
    const rows = useMemo(
        () => (openOrder && !known.some((order) => order.id === openOrder.id) ? [...known, openOrder] : known),
        [known, openOrder],
    );
    const duplicateGuard = useDuplicateDispatchGuard(rows, useCommittedTwin(orders, getConfirmBlockingTwin, openOrder));
    const stockGuard = useStockShortfallGuard(rows, products);
    const [asked, setAsked] = useState<Asked | null>(null);

    const write: StatusWriter = (id, status, reason, reasonId) =>
        follow(id, status, () => updateOrderStatus(id, status, reason, reasonId));

    /** A change nothing else on screen speaks for. A failed one speaks for itself (updateOrderStatus). */
    const writeAndTell = async (order: Order, status: Order["status"]) => {
        const { id, status: before, customer_name } = order;
        const result = await write(id, status);
        if (result.success) announceStatus(t, status, before === status ? undefined : () => { void write(id, before); }, customer_name);
    };

    /** True when a question is on screen that carries the change from here; the duplicate question comes before the stock one. */
    const holds = (id: string, status: Order["status"], proceed: () => void): boolean =>
        duplicateGuard.holdStatusChange(id, status, () => {
            if (!stockGuard.holdStatusChange(id, status, proceed)) proceed();
        }) || stockGuard.holdStatusChange(id, status, proceed);

    const closeOrder = useCloseOrder(write);
    const askedOrder = asked ? rows.find((order) => order.id === asked.order.id) ?? asked.order : null;
    const ask = (question: Asked["question"]) => setAsked((current) => current && { ...current, question });

    return {
        /** A status the open order was given; its own sheet says how it went. */
        change: async (id: string, status: Order["status"], reason?: string, reasonId?: string): Promise<StatusUpdateResult> => {
            const order = rows.find((candidate) => candidate.id === id);
            if (order && holds(id, status, () => { void writeAndTell(order, status); })) return { success: false, held: true };
            return write(id, status, reason, reasonId);
        },
        /** A card's status was tapped. */
        askStatus: (order: Order) => setAsked({ order, question: "status" }),
        askedOrder,
        question: asked?.question ?? null,
        dismiss: () => ask(null),
        /** A status picked for the asked order: a cancelled or refused one asks why first. */
        pick: (status: Order["status"]) => {
            if (!askedOrder) return;
            if (status === "cancelled" || status === "rejected") {
                ask(status);
                return;
            }
            const proceed = () => { void writeAndTell(askedOrder, status); };
            if (!holds(askedOrder.id, status, proceed)) proceed();
        },
        close: (status: "cancelled" | "rejected", reason: string, reasonId: string | undefined, ourFault: boolean) => {
            if (askedOrder) void closeOrder(askedOrder, status, reason, reasonId, ourFault);
        },
        duplicateDialog: duplicateGuard.dialogProps,
        stockDialog: stockGuard.dialogProps,
    };
}

export type PhoneStatusChanges = ReturnType<typeof usePhoneStatusChanges>;
