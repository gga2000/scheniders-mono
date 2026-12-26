import { useState, useEffect } from "react";
import { Order, OrderItem } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { announceStatus } from "@/lib/orders/announce-status";

/** What a status change came to. */
export interface StatusUpdateResult {
    success: boolean;
    error?: string;
    /** A newer change of the same order took this one's place. */
    superseded?: boolean;
    /** The duplicate or stock question is on screen and carries the change from here. */
    held?: boolean;
}

interface UseOrderDetailsStateProps {
    order: Order | null;
    open: boolean;
    onClose: () => void;
    onStatusUpdate?: (orderId: string, status: Order["status"], reason?: string) => Promise<StatusUpdateResult>;
    onDelete?: (orderId: string) => Promise<{ success: boolean; error?: string }>;
    splitOrder?: (orderId: string, keptItems: OrderItem[], returnedItems: OrderItem[]) => Promise<{ success: boolean; error?: string }>;
    /** Phones: the next order can be on screen when a change is told, so it says whose order changed. */
    namesCustomer?: boolean;
    t: (key: string) => string;
}

/** Seconds the last delete button stays shut. */
const DELETE_WAIT = 5;

export function useOrderDetailsState({
    order,
    open,
    onClose,
    onStatusUpdate,
    onDelete,
    splitOrder,
    namesCustomer = false,
    t
}: UseOrderDetailsStateProps) {
    // Tab state; the history tab loads its own data (OrderHistory).
    const [activeTab, setActiveTab] = useState<"details" | "timeline">("details");
    // The order a status change is on its way for. The window can move on to
    // another order before the answer comes, and that one is not busy.
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deleteCountdown, setDeleteCountdown] = useState(DELETE_WAIT);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showSplitDialog, setShowSplitDialog] = useState(false);

    // Reset when closed
    useEffect(() => {
        if (!open) {
            setActiveTab("details");
            setShowSplitDialog(false);
        }
    }, [open]);

    // "Delete this order?" was asked about one order: it does not follow to the next.
    const orderId = order?.id;
    useEffect(() => {
        setShowDeleteConfirm(false); // eslint-disable-line react-hooks/set-state-in-effect -- it closes with the order it was asked about
        setDeleteCountdown(DELETE_WAIT);
    }, [open, orderId]);

    // Delete countdown timer
    useEffect(() => {
        let timer: NodeJS.Timeout;
        if (showDeleteConfirm && deleteCountdown > 0) {
            timer = setTimeout(() => setDeleteCountdown(prev => prev - 1), 1000);
        }
        return () => clearTimeout(timer);
    }, [showDeleteConfirm, deleteCountdown]);

    // Handlers
    const handleDeleteClick = () => {
        setShowDeleteConfirm(true);
        setDeleteCountdown(DELETE_WAIT);
    };

    const handleDeleteConfirm = async () => {
        if (!order || !onDelete || deleteCountdown > 0) return;
        setIsDeleting(true);
        const result = await onDelete(order.id);
        setIsDeleting(false);
        if (result.success) {
            setShowDeleteConfirm(false);
            onClose();
            toast.success(t("toast.orderDeleted"), t("toast.orderDeletedDesc"));
        } else {
            toast.error(t("toast.deleteFailed"), result.error || t("orderDetail.deleteFailed"));
        }
    };

    const handleCancelDelete = () => {
        setShowDeleteConfirm(false);
        setDeleteCountdown(DELETE_WAIT);
    };

    const handleSplitOrder = async (kept: OrderItem[], returned: OrderItem[]) => {
        if (!order || !splitOrder) return false;
        const result = await splitOrder(order.id, kept, returned);
        if (result.success) {
            onClose();
        } else {
            toast.error(t("toast.splitFailed"), result.error || t("toast.splitFailedDesc"));
        }
        return result.success;
    };

    const handleStatusChangeForm = async (
        newStatus: Order["status"],
        setOrderLocal: React.Dispatch<React.SetStateAction<Order | null>>
    ) => {
        if (!onStatusUpdate || !order) return;
        const { id, status: previousStatus, customer_name } = order;
        // The answer, or an Undo pressed later, can come while another order is open: only this one is touched.
        const putStatus = (status: Order["status"]) =>
            setOrderLocal((current) => (current?.id === id ? { ...current, status } : current));

        setUpdatingId(id);
        putStatus(newStatus);
        const result = await onStatusUpdate(id, newStatus);
        setUpdatingId((current) => (current === id ? null : current));

        if (!result.success) {
            if (result.superseded) return;
            putStatus(previousStatus);
            // Held is not failed: the question on screen makes the change, or the merchant leaves it.
            if (!result.held) toast.error(t("toast.statusFailed"), result.error || t("orderDetail.statusFailed"));
            return;
        }

        // Same toast as a status change from the list: it says what happened and can undo it.
        const undo = async () => {
            const undone = await onStatusUpdate(id, previousStatus);
            if (undone.success) putStatus(previousStatus);
        };
        announceStatus(t, newStatus, previousStatus !== newStatus ? () => { void undo(); } : undefined, namesCustomer ? customer_name : undefined);
    };

    return {
        activeTab, setActiveTab,
        isUpdatingStatus: updatingId !== null && updatingId === orderId,
        handleStatusChangeForm,
        showDeleteConfirm, deleteCountdown, isDeleting,
        handleDeleteClick, handleDeleteConfirm, handleCancelDelete,
        showSplitDialog, setShowSplitDialog, handleSplitOrder,
    };
}
