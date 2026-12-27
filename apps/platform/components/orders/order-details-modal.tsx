"use client";

import { AnimatePresence } from "framer-motion";
import { Dialog } from "@scheniders/ui/dialog";
import { PhoneOrderSheet } from "@/components/mobile/orders/open-order/phone-order-sheet";
import { BlacklistDialog } from "@/components/orders/blacklist-dialog";
import { CreateOrderModal } from "./create-order-modal";
import { OrderEditConflictDialog } from "./order-details/order-edit-conflict-dialog";
import { useOrderDetailsModel, buildOrderDetailsActions, type OrderDetailsView, type OrderDetailsModalProps } from "./order-details/use-order-details-model";
import { OrderWindow } from "./order-window/order-window";
import { ProductPicker } from "./product-picker";
import { SplitOrderDialog } from "./split-order-dialog";

/** One open order: the two-column window on wide screens, the full-height sheet on phones, and the dialogs both open. */
export function OrderDetailsModal(props: OrderDetailsModalProps) {
    const base = useOrderDetailsModel(props);
    const { order, onClose } = base;
    // IMPORTANT: Do NOT return null here — the <Dialog> must always render
    // so Radix can see `open` go from true → false and properly clean up
    // inert attributes / scroll locks on the body.  Otherwise, clicks on the
    // underlying page stop working until a full refresh.
    if (!order) {
        return (
            <Dialog open={false} onOpenChange={() => onClose()}>
                {null}
            </Dialog>
        );
    }
    const m: OrderDetailsView = { ...base, ...buildOrderDetailsActions(base, order), order };
    const { open, checkOrderIdExists, isMobile, handleProductSelect, showProductPicker, setShowProductPicker, hasUnsavedEdits, closeDialog, getBlacklistEntry, addToBlacklist, removeFromBlacklist, blacklistDialogOpen, setBlacklistDialogOpen, blacklistDialogMode, showSplitDialog, setShowSplitDialog, handleSplitOrder, showCreateOrderModal, setShowCreateOrderModal, orderInitialData, setOrderInitialData, createOrder, conflict, resolveConflict, dismissConflict } = m;

    const windowOpen = open && !showCreateOrderModal;
    return (
        <>
            <Dialog
                open={windowOpen}
                onOpenChange={() => {
                    if (showProductPicker) return;
                    // Escape belongs to the reasons dialog while it is up, not to the window under it.
                    if (closeDialog.open || conflict) return;
                    // A stray click beside the wide window, or Escape, must not throw away
                    // an edit in progress: «إلغاء» and the X are the ways out of one.
                    if (!isMobile && hasUnsavedEdits) return;
                    onClose();
                }}
                modal={!showProductPicker}
            >
                {isMobile ? (
                    // `propagate`: the sheet also slides away when the page drops this whole window.
                    <AnimatePresence propagate>{windowOpen && <PhoneOrderSheet m={m} run={props.run} />}</AnimatePresence>
                ) : (
                    <OrderWindow m={m} />
                )}
            </Dialog>

            {showSplitDialog && (
                <SplitOrderDialog
                    order={order}
                    open={showSplitDialog}
                    onClose={() => setShowSplitDialog(false)}
                    onConfirm={handleSplitOrder}
                />
            )}

            {/* Product Picker Modal - Outside Dialog for proper z-index */}
            <ProductPicker open={showProductPicker} onClose={() => setShowProductPicker(false)} onPick={(lines) => lines.forEach((line) => handleProductSelect(line))} />

            {/* Create Order Modal for Reorder */}
            {showCreateOrderModal && (
                <CreateOrderModal
                    open={showCreateOrderModal}
                    onClose={() => {
                        setShowCreateOrderModal(false);
                        setOrderInitialData(null);
                    }}
                    onCreate={createOrder}
                    checkOrderIdExists={checkOrderIdExists}
                    initialData={orderInitialData ?? undefined}
                />
            )}

            {conflict && (
                <OrderEditConflictDialog
                    conflict={conflict}
                    onKeep={(side) => void resolveConflict(side)}
                    onClose={dismissConflict}
                />
            )}

            <BlacklistDialog
                open={blacklistDialogOpen}
                onClose={() => setBlacklistDialogOpen(false)}
                mode={blacklistDialogMode}
                customerName={order.customer_name}
                customerPhone={order.phone}
                existingEntry={getBlacklistEntry(order.phone)}
                onConfirm={async (reason, notes) => {
                    if (blacklistDialogMode === "add" && reason) {
                        await addToBlacklist(order.phone, reason, notes);
                    } else if (blacklistDialogMode === "remove") {
                        await removeFromBlacklist(order.phone);
                    }
                }}
            />
        </>
    );
}
