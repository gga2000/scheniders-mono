"use client";

import { CancellationReasonDialog } from "@/components/orders/cancellation-reason-dialog";
import { DuplicateConfirmDialog } from "@/components/orders/duplicate-confirm-dialog";
import { StockShortfallDialog } from "@/components/orders/stock-shortfall-dialog";
import { OrderStatusSheet } from "./order-status-sheet";
import type { PhoneStatusChanges } from "./use-phone-status-changes";

/** The questions a status change on the phone's orders page can ask: which status, why it is closed, and the two warnings. */
export function PhoneStatusDialogs({ changes }: { changes: PhoneStatusChanges }) {
    const { askedOrder, question, dismiss, pick, close, duplicateDialog, stockDialog } = changes;
    return (
        <>
            <OrderStatusSheet order={askedOrder} open={question === "status"} onClose={dismiss} onPick={pick} />
            <CancellationReasonDialog
                open={question === "cancelled" || question === "rejected"}
                onClose={dismiss}
                onConfirm={(reason, reasonId, ourFault) => close(question === "rejected" ? "rejected" : "cancelled", reason, reasonId, ourFault)}
                order={askedOrder}
                customerName={askedOrder?.customer_name}
                orderId={askedOrder && (askedOrder.sequence_number ? String(askedOrder.sequence_number) : askedOrder.order_id) || undefined}
                type={question === "rejected" ? "reject" : "cancel"}
            />
            <DuplicateConfirmDialog {...duplicateDialog} />
            <StockShortfallDialog {...stockDialog} />
        </>
    );
}
