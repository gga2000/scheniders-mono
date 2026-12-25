"use client";

import { Dialog, DialogDescription, DialogHeader } from "@scheniders/ui/dialog";
import { OrderHistory } from "./order-history/order-history";
import { ProductPicker } from "./product-picker";
import { OrderCustomerCard } from "./order-customer-card";
import { OrderItemsEditor } from "./order-items-editor";
import { OrderNotes } from "./order-notes";
import { OrderAdProfit } from "./order-ad-profit";
import { OrderGiftBlock } from "./order-gift-block";
import { ConfirmHelperBox } from "./confirm-helper-box";
import { SplitOrderDialog } from "./split-order-dialog";
import { CreateOrderModal } from "./create-order-modal";
import { orderReasonText } from "@/lib/order-format-utils";
import { ChevronDown, XCircle } from "lucide-react";
import { PhoneOrderNextStep } from "@/components/mobile/orders/phone-order-next-step";
import { nextStepOf } from "./card/full-card-actions";
import { BlacklistDialog } from "@/components/orders/blacklist-dialog";
import { useOrderDetailsModel, buildOrderDetailsActions, type OrderDetailsView, type OrderDetailsModalProps } from "./order-details/use-order-details-model";
import { OrderEditBroughtBack } from "./order-details/order-edit-brought-back";
import { OrderDetailsHeaderSection } from "./order-details/order-details-header-section";
import { OrderDetailsStatusSection } from "./order-details/order-details-status-section";
import { OrderDetailsFooterSection } from "./order-details/order-details-footer-section";
import { OrderEditConflictDialog } from "./order-details/order-edit-conflict-dialog";
import { OrderWindow } from "./order-window/order-window";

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
    const { open, onStatusUpdate, checkOrderIdExists, isMobile, t, PromptComponent, recordContact, isEditing, formData, handleEdit, updateFormData, handleRemoveItem, handleUpdateItemQuantity, handleAddItem, handleProductSelect, showProductPicker, setShowProductPicker, orderDateError, hasUnsavedEdits, closeDialog, getBlacklistEntry, addToBlacklist, removeFromBlacklist, blacklistDialogOpen, setBlacklistDialogOpen, blacklistDialogMode, activeTab, isUpdatingStatus, showSplitDialog, setShowSplitDialog, handleSplitOrder, handleStatusChange, showCreateOrderModal, setShowCreateOrderModal, orderInitialData, setOrderInitialData, createOrder, ContentWrapper, primeEdit, setOrder, conflict, resolveConflict, dismissConflict } = m;

    return (
        <>
            <Dialog
                open={open && !showCreateOrderModal}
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
                {/* Wide screens: the two-column order window. Phones keep the bottom sheet below. */}
                {!isMobile ? <OrderWindow m={m} /> : (
                <ContentWrapper
                    className={isMobile ? "" : "max-w-4xl"}
                    hideCloseButton={true}
                    {...(isMobile ? { onClose } : {})}
                >
                    {/* Header Area */}
                    <DialogHeader className="space-y-0 pb-0 group relative">
                        <OrderDetailsHeaderSection m={m} />

                        {/* Phones: the one step this order waits for, big; the other statuses fold under it. */}
                        {!isEditing && onStatusUpdate && <PhoneOrderNextStep order={order} busy={isUpdatingStatus} onStep={handleStatusChange} />}
                        {!isEditing && onStatusUpdate && nextStepOf(order, Boolean(order.is_return)) ? (
                            <details className="group">
                                <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between rounded-2xl bg-foreground/[0.05] px-4 text-[15px] font-bold text-foreground [&::-webkit-details-marker]:hidden">
                                    {t("orderWindow.status.other")}
                                    <ChevronDown className="h-5 w-5 transition-transform group-open:rotate-180" />
                                </summary>
                                <OrderDetailsStatusSection m={m} />
                            </details>
                        ) : (
                            <OrderDetailsStatusSection m={m} />
                        )}


                        <DialogDescription className="sr-only">
                            {t("orders.ui.detailsFor", { id: order.order_id })}
                        </DialogDescription>
                    </DialogHeader>

                    <OrderEditBroughtBack m={m} className="mb-3" />

                    {activeTab === "timeline" && (
                        <div className="py-2">
                            <OrderHistory order={order} />
                        </div>
                    )}

                    {/* Details Content (default) */}
                    {/* While an edit's Prime review is open it takes the body's place, above the footer */}
                    {activeTab === "details" && !primeEdit.review && (
                        <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-2">

                            {/* Customer Info Card - Compact & Organized */}
                            <OrderCustomerCard
                                isEditing={isEditing}
                                order={order}
                                formData={formData}
                                updateFormData={updateFormData}
                                onStatusUpdate={onStatusUpdate}
                                isUpdatingStatus={isUpdatingStatus}
                                handleStatusChange={handleStatusChange}
                                orderDateError={orderDateError}
                                onRequestEdit={handleEdit}
                                onContactRecorded={recordContact}
                            />

                            {/* The gift: card, sender, receiver, who pays, print */}
                            {!isEditing && <OrderGiftBlock order={order} />}

                            {/* The confirm helper (a shop switch): the offer to suggest while confirming a new order */}
                            {!isEditing && (
                                <ConfirmHelperBox
                                    order={order}
                                    onAdded={(next) => setOrder((current) => (current ? { ...current, ...next } : current))}
                                />
                            )}

                            {/* Products Card */}
                            <OrderItemsEditor
                                isEditing={isEditing}
                                order={order}
                                formData={formData}
                                updateFormData={updateFormData}
                                handleAddItem={handleAddItem}
                                handleUpdateItemQuantity={handleUpdateItemQuantity}
                                handleRemoveItem={handleRemoveItem}
                            />

                            {!isEditing && <OrderAdProfit order={order} />}

                            {/* Notes Cards */}
                            <OrderNotes
                                isEditing={isEditing}
                                order={order}
                                formData={formData}
                                updateFormData={updateFormData}
                            />

                            {/* Rejection Reason */}
                            {
                                order.status === "rejected" && order.rejection_reason && (
                                    <div className="bg-[var(--background)] rounded-xl border border-[var(--card-border)] p-4">
                                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2">
                                            <XCircle className="w-4 h-4 text-muted" />
                                            {t("orderDetail.rejectionReason")}
                                        </h4>
                                        <p className="text-sm text-muted">{orderReasonText(order.rejection_reason, t)}</p>
                                    </div>
                                )
                            }
                        </div>
                    )}

                    <OrderDetailsFooterSection m={m} />
                </ContentWrapper>
                )}
            </Dialog >

            {showSplitDialog && order && (
                <SplitOrderDialog
                    order={order}
                    open={showSplitDialog}
                    onClose={() => setShowSplitDialog(false)}
                    onConfirm={handleSplitOrder}
                />
            )}

            {/* Product Picker Modal - Outside Dialog for proper z-index */}
            < ProductPicker
                open={showProductPicker}
                onClose={() => setShowProductPicker(false)
                }
                onSelect={handleProductSelect}
                // The wide order window gets the wide picker; the phone sheet keeps the list.
            />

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

            {/* Dynamic async prompt dialog */}
            <PromptComponent />

            {/* Blacklist dialog */}
            {order && (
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
            )}
        </>
    );
}
