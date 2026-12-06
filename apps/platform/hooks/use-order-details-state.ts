import { useState, useEffect } from "react";
import { Order, OrderItem } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { getBaseOrderId } from "@/lib/utils";

interface UseOrderDetailsStateProps {
    order: Order | null;
    open: boolean;
    onClose: () => void;
    onUpdate: (orderId: string, updates: Partial<Order>) => Promise<{ success: boolean; error?: string }>;
    onStatusUpdate?: (orderId: string, status: Order["status"], reason?: string) => Promise<{ success: boolean; error?: string; superseded?: boolean }>;
    onDelete?: (orderId: string) => Promise<{ success: boolean; error?: string }>;
    splitOrder?: (orderId: string, keptItems: OrderItem[], returnedItems: OrderItem[]) => Promise<{ success: boolean; error?: string }>;
    promptUser: (options: { title: string; description?: string; placeholder?: string; confirmLabel?: string; cancelLabel?: string }) => Promise<string | null>;
    t: (key: string) => string;
}

export function useOrderDetailsState({
    order,
    open,
    onClose,
    onUpdate,
    onStatusUpdate,
    onDelete,
    splitOrder,
    promptUser,
    t
}: UseOrderDetailsStateProps) {

    // Tab state; the history tab loads its own data (OrderHistory).
    const [activeTab, setActiveTab] = useState<"details" | "timeline">("details");


    // Status State
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

    // Delete State
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deleteCountdown, setDeleteCountdown] = useState(5);
    const [isDeleting, setIsDeleting] = useState(false);

    // Return State

    // Replacement State

    // Split Order State
    const [showSplitDialog, setShowSplitDialog] = useState(false);

    // Reset when closed
    useEffect(() => {
        if (!open) {
            setActiveTab("details");
            setShowDeleteConfirm(false);
            setDeleteCountdown(5);
            setShowSplitDialog(false);
        }
    }, [open]);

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
        setDeleteCountdown(5);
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
        setDeleteCountdown(5);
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

        setIsUpdatingStatus(true);
        const previousStatus = order.status;

        // Optimistic update
        setOrderLocal(prev => prev ? { ...prev, status: newStatus } : null);

        let rejectionReason: string | undefined;
        if (newStatus === "cancelled") {
            const promptResult = await promptUser({
                title: t("orderDetail.cancelTitle"),
                description: t("orderDetail.cancelReason"),
                placeholder: t("orders.cxl.typeCancel"),
                confirmLabel: t("orderDetail.cancelConfirm"),
                cancelLabel: t("orders.cxl.keep"),
            });
            if (promptResult === null) {
                // User cancelled, revert
                setOrderLocal(prev => prev ? { ...prev, status: previousStatus } : null);
                setIsUpdatingStatus(false);
                return;
            }
            rejectionReason = promptResult;
        }

        const result = await onStatusUpdate(order.id, newStatus, rejectionReason);

        if (!result.success) {
            if (!result.superseded) {
                toast.error(t("toast.statusFailed"), result.error || t("orderDetail.statusFailed"));
                // Revert on failure
                setOrderLocal(prev => prev ? { ...prev, status: previousStatus } : null);
            }
        } else {
            // Same toast as a status change from the list: it says what happened and can undo it.
            const undo = async () => {
                const undone = await onStatusUpdate(order.id, previousStatus);
                if (undone.success) setOrderLocal(prev => prev ? { ...prev, status: previousStatus } : null);
            };
            toast.success(t("toast.statusUpdated"), {
                description: t("toast.statusUpdatedDesc").replace("{status}", t(`orders.status.${newStatus}`)),
                action: previousStatus !== newStatus
                    ? { label: t("toast.undo"), onClick: () => { void undo(); } }
                    : undefined,
            });
        }

        setIsUpdatingStatus(false);
    };


    return {
        activeTab, setActiveTab,
        isUpdatingStatus, handleStatusChangeForm,
        showDeleteConfirm, deleteCountdown, isDeleting,
        handleDeleteClick, handleDeleteConfirm, handleCancelDelete,
        showSplitDialog, setShowSplitDialog, handleSplitOrder,
    };
}
