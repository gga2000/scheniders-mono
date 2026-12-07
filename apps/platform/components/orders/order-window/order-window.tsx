"use client";

import { useState } from "react";
import { DialogDescription, DialogWindowContent } from "@scheniders/ui/dialog";
import { X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { CancellationReasonDialog } from "../cancellation-reason-dialog";
import { OrderHistory } from "../order-history/order-history";
import { OrderGiftBlock } from "../order-gift-block";
import { RefundBanner } from "../refund-banner";
import { ReplacementBanner } from "../replacement-banner";
import { PrimeEditReview } from "../order-details/prime-edit-review";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OrderWindowHeader } from "./order-window-header";
import { OrderWindowStatus } from "./order-window-status";
import { OrderWindowProducts, type ZoomedImage } from "./order-window-products";
import { OrderWindowNotes } from "./order-window-notes";
import { OrderWindowDelivery } from "./order-window-delivery";
import { OrderWindowRail } from "./order-window-rail";
import { OrderWindowRailEdit } from "./order-window-rail-edit";
import { OrderWindowFooter } from "./order-window-footer";
import { OW_CARD } from "./ui";

/**
 * From 1140px wide the window shows two columns that scroll on their own; below
 * it, one column and the body scrolls as a whole.
 */
const COLUMN = "min-w-0 min-[1140px]:min-h-0 min-[1140px]:overflow-y-auto";

/**
 * The order window on wide screens: one order, everything in view. A fixed
 * header, the status row, two columns (what was ordered on the left, who and
 * where on the right) and a fixed footer. It hangs from the top of the screen,
 * so it only ever grows downward, and editing happens in the same place.
 * Phones keep the bottom sheet (OrderDetailsModal).
 */
export function OrderWindow({ m }: { m: OrderDetailsView }) {
    const { order, t, isEditing, isSaving, activeTab, primeEdit, formData, closeDialog, setCloseDialog, closeOrder, isEditingId, cancelIdEdit } = m;
    const [zoomed, setZoomed] = useState<ZoomedImage | null>(null);

    return (
        <DialogWindowContent
            data-order-window=""
            // A warm dim with no blur: the list stays readable behind the window.
            overlayClassName="bg-[rgba(24,22,18,0.46)] backdrop-blur-none"
            // Escape backs out of an open photo or the id box first; only the next press closes the window.
            onEscapeKeyDown={(event) => {
                if (zoomed) {
                    event.preventDefault();
                    setZoomed(null);
                    return;
                }
                if (!isEditingId) return;
                event.preventDefault();
                cancelIdEdit();
            }}
            className={cn(
                // Window-only colours: field/chip outline, the soft strip tone, the body the cards sit
                // on and the tint of a card's closing row. Dark gets its own values here, so the
                // window does not lean on the dark sheet's class-name rules.
                "[--ow-top:clamp(12px,4.4dvh,40px)] [--ow-line:#CFCAC4] [--ow-soft:var(--background-soft)] dark:[--ow-line:#4a4842] dark:[--ow-soft:#242320]",
                "[--ow-body:#F7F4EF] [--ow-tint:#FBFAF7] dark:[--ow-body:#131211] dark:[--ow-tint:#211F1D]",
                // The picked chip: ink on light. Dark follows the dark theme's own "selected" look
                // (accent tint, accent text, hairline), the same as every other dialog there.
                "[--ow-on:#1E1E1E] [--ow-on-text:#FFFFFF] [--ow-on-line:#1E1E1E]",
                "dark:[--ow-on:rgba(229,36,59,0.12)] dark:[--ow-on-text:#E5243B] dark:[--ow-on-line:rgba(229,36,59,0.4)]",
                // Centred with auto margins, never a transform: a transform would trap the
                // reasons dialog (position: fixed) inside the window.
                "inset-x-0 top-[var(--ow-top)] mx-auto w-[min(1160px,calc(100vw-32px))]",
                "max-h-[calc(100dvh-var(--ow-top)-16px)] rounded-[24px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]",
                // Editing gets the full height at once, so the window does not jump as fields appear.
                isEditing && "h-[844px]",
            )}
        >
            <OrderWindowHeader m={m} />
            <DialogDescription className="sr-only">{t("orders.ui.detailsFor", { id: order.order_id })}</DialogDescription>
            <OrderWindowStatus m={m} />

            {activeTab === "timeline" ? (
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                    <OrderHistory order={order} />
                </div>
            ) : primeEdit.review && primeEdit.view ? (
                // Saving an edit Prime will get: what changes at Prime, before it is sent.
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                    <PrimeEditReview
                        review={primeEdit.review}
                        view={primeEdit.view}
                        city={(formData.city ?? order.city ?? "") as string}
                        isSaving={isSaving}
                        onSave={primeEdit.confirm}
                        onBack={primeEdit.back}
                    />
                </div>
            ) : (
                <div className="grid min-h-0 flex-1 grid-cols-1 gap-[18px] overflow-y-auto bg-[var(--ow-body)] px-6 py-3.5 min-[1140px]:grid-cols-[minmax(0,1fr)_440px] min-[1140px]:overflow-hidden">
                    <div className={cn("flex flex-col gap-3", COLUMN)}>
                        <RefundBanner order={order} />
                        <ReplacementBanner order={order} />
                        <OrderWindowProducts m={m} onZoom={setZoomed} />
                        {/* The gift: card, sender, receiver, who pays, print */}
                        {!isEditing && <OrderGiftBlock order={order} />}
                        {!isEditing && <OrderWindowDelivery m={m} />}
                        <OrderWindowNotes m={m} />
                        {order.status === "rejected" && order.rejection_reason && (
                            <div className={cn(OW_CARD, "shrink-0 p-4")}>
                                <h3 className="mb-1.5 flex items-center gap-2 text-sm font-bold text-foreground">
                                    <XCircle className="h-4 w-4 text-muted" />
                                    {t("orderDetail.rejectionReason")}
                                </h3>
                                <p className="text-sm text-muted">{order.rejection_reason}</p>
                            </div>
                        )}
                    </div>
                    <div className={COLUMN}>
                        {isEditing ? <OrderWindowRailEdit m={m} /> : <OrderWindowRail m={m} />}
                    </div>
                </div>
            )}

            <OrderWindowFooter m={m} />

            {/* A product photo, large. Inside the window so it stays on top of it; any press closes it. */}
            {zoomed && (
                <div
                    role="dialog"
                    aria-label={zoomed.label}
                    onClick={() => setZoomed(null)}
                    className="fixed inset-0 z-[60] flex cursor-zoom-out items-center justify-center bg-black/70 p-8"
                    data-order-window-zoom=""
                >
                    <figure className="flex max-h-full flex-col items-center gap-3">
                        <img src={zoomed.src} alt={zoomed.label} className="max-h-[min(72dvh,640px)] max-w-[min(86vw,640px)] rounded-[22px] bg-white object-contain shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]" />
                        <figcaption className="text-sm font-bold text-white">{zoomed.label}</figcaption>
                    </figure>
                    <button
                        type="button"
                        onClick={() => setZoomed(null)}
                        className="absolute right-6 top-6 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                        title={t("orderWindow.zoom.close")}
                        aria-label={t("orderWindow.zoom.close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>
            )}

            {/* Cancel / reject: the same reasons dialog as the list, with Undo. It lives
                inside the window so it stays clickable while the window is open. */}
            <CancellationReasonDialog
                open={closeDialog.open}
                onClose={() => setCloseDialog((current) => ({ ...current, open: false }))}
                onConfirm={(reason, reasonId, ourFault) => {
                    void closeOrder(order, closeDialog.status, reason, reasonId, ourFault);
                }}
                order={order}
                customerName={order.customer_name}
                orderId={order.sequence_number ? String(order.sequence_number) : order.order_id}
                type={closeDialog.status === "rejected" ? "reject" : "cancel"}
            />
        </DialogWindowContent>
    );
}
