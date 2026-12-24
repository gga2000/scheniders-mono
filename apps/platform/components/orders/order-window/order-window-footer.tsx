"use client";

import { AlertTriangle, MessageCircle, PackagePlus, Save, Scissors, Send, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTextDir } from "@/hooks/use-language";
import { canMoveToTrash } from "@/lib/order-trash";
import { RefundEntry } from "../refund-entry";
import { ReplaceEntry } from "../replace-entry";
import { SplitUndoEntry } from "../order-details/split-undo-entry";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OW_BTN } from "./ui";

const FRAME = "flex shrink-0 items-center gap-2 border-t border-[var(--card-border)] px-6 py-3.5";
const PRIMARY = "inline-flex h-[42px] shrink-0 items-center gap-2 rounded-xl bg-green-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Bottom row of the order window. Viewing: the quiet order actions on the left
 * (each with its name), one filled button on the right. Editing: what is
 * unsaved, then Cancel and Save. A delete asks first, in place.
 */
export function OrderWindowFooter({ m }: { m: OrderDetailsView }) {
    const dir = useTextDir();
    const { onDelete, order, isSendingTemplate, t, isEditing, isSaving, handleCancel, primeEdit, hasUnsavedEdits, showDeleteConfirm, deleteCountdown, isDeleting, handleDeleteClick, handleDeleteConfirm, handleCancelDelete, setShowSplitDialog, handleWhatsApp, handleSendTemplate, handleReorder } = m;

    // The Prime review shows in the body with its own Save and Back.
    if (primeEdit.review) return null;

    if (showDeleteConfirm) {
        return (
            <div className={cn(FRAME, "bg-rose-50 dark:bg-rose-950/30")}>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-900/40">
                    <AlertTriangle className="h-5 w-5 text-rose-600" />
                </div>
                <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-rose-900 dark:text-rose-200">{t("orderDetail.deleteOrderTitle")}</h4>
                    <p className="text-[13px] text-rose-700 dark:text-rose-300"><bdi dir={dir}>{t("orderDetail.deleteOrderMsg").replace("{id}", order.order_id)}</bdi></p>
                </div>
                <button type="button" onClick={handleCancelDelete} className={cn(OW_BTN, "h-[42px] px-4 text-sm")}>
                    {t("orderDetail.cancel")}
                </button>
                <button
                    type="button"
                    onClick={handleDeleteConfirm}
                    disabled={deleteCountdown > 0 || isDeleting}
                    className="inline-flex h-[42px] shrink-0 items-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-rose-200 disabled:text-rose-400"
                >
                    <Trash2 className="h-4 w-4" />
                    {deleteCountdown > 0 ? t("orderDetail.waitDelete").replace("{n}", String(deleteCountdown)) : isDeleting ? t("orderDetail.deleting") : t("orderDetail.permanentDelete")}
                </button>
            </div>
        );
    }

    if (isEditing) {
        return (
            <div className={FRAME}>
                {hasUnsavedEdits && (
                    <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-foreground" role="status">
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-500" />
                        {t("orderWindow.unsaved")}
                    </span>
                )}
                <span className="flex-1" />
                <button type="button" onClick={handleCancel} disabled={isSaving} className={cn(OW_BTN, "h-[42px] px-4 text-sm")}>
                    <X className="h-4 w-4" />
                    {t("orderDetail.cancel")}
                </button>
                <button type="button" onClick={primeEdit.requestSave} disabled={isSaving} className={PRIMARY}>
                    <Save className="h-4 w-4" />
                    {isSaving ? t("orderDetail.saving") : t("orderDetail.saveChanges")}
                </button>
            </div>
        );
    }

    const canRefundOrReplace = (order.status === "delivered" || order.status === "completed") && !order.is_return && !order.is_replacement;
    const canSplit = (order.status === "confirmed" || order.status === "in_transit" || order.status === "delivered") && !order.is_return && (order.items?.length ?? 0) > 1;
    const canDelete = Boolean(onDelete) && canMoveToTrash(order);

    return (
        <div className={FRAME}>
            <button type="button" onClick={handleReorder} className={OW_BTN}>
                <PackagePlus className="h-4 w-4" />
                {t("orderDetail.reorder")}
            </button>
            {canRefundOrReplace && <RefundEntry order={order} />}
            {canRefundOrReplace && <ReplaceEntry order={order} />}
            {canSplit && (
                <button type="button" onClick={() => setShowSplitDialog(true)} className={OW_BTN}>
                    <Scissors className="h-4 w-4" />
                    {t("orderWindow.split")}
                </button>
            )}
            {!order.is_return && <SplitUndoEntry m={m} className={OW_BTN} />}
            {canDelete && (
                <>
                    <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-[var(--card-border)]" />
                    {/* The hover tint is a hex, not `hover:bg-red-50`: the orders dark sheet tints any dialog button whose class holds "bg-red-50". */}
                    <button type="button" onClick={handleDeleteClick} className={cn(OW_BTN, "border-transparent bg-transparent text-red-700 hover:bg-[#FEF2F2] dark:text-red-400 dark:hover:bg-red-950/40")}>
                        <Trash2 className="h-4 w-4" />
                        {t("orderWindow.delete")}
                    </button>
                </>
            )}
            <span className="flex-1" />
            {/* The confirmation template only goes to a new order, so the button only shows on one. */}
            {order.status === "new" && (
                <button type="button" onClick={handleSendTemplate} disabled={isSendingTemplate} className={cn(OW_BTN, "h-[42px] px-4 text-sm")} title={t("orderDetail.sendConfirmTooltip")}>
                    {isSendingTemplate ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Send className="h-4 w-4" />}
                    {t("orderWindow.sendTemplate")}
                </button>
            )}
            <button type="button" onClick={handleWhatsApp} className={PRIMARY}>
                <MessageCircle className="h-[17px] w-[17px]" />
                {t("orderWindow.openWhatsApp")}
            </button>
        </div>
    );
}
