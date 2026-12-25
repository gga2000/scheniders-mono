"use client";

import { useState, useEffect } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useLanguage } from "@/hooks/use-language";
import { DialogContent, BottomSheetContent } from "@scheniders/ui/dialog";
import { generateWhatsAppLink } from "@/lib/utils";
import { helloByName } from "@/lib/greeting-name";
import { formatPhoneForDisplay } from "@/lib/order-utils";
import { getAllGovernorateCodes } from "@/lib/address-validator";
import type { Order, MessageTemplate } from "@/lib/supabase";
import { supabase } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { usePrompt } from "@scheniders/ui/prompt-dialog";
import type { CreateOrderModalInitialData } from "@/components/orders/create-order-modal";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useOrderDetailsForm, useOrderIdEdit } from "@/hooks/use-order-details-form";
import { useOrderDetailsState } from "@/hooks/use-order-details-state";
import { useOrderCrud } from "@/hooks/use-order-crud";
import { useStartOrderConversation } from "@/hooks/chat/use-conversations";
import { useChatStore } from "@/store/use-chat-store";
import { ORDER_STATUS_ICONS } from "@/lib/order-status-icons";
import { offersStatus } from "@/lib/orders/offered-status";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { useStatusLabel } from "@/hooks/use-status-label";
import { useRecordContact } from "@/hooks/use-record-contact";
import { useKeptOrderEdit } from "@/hooks/use-kept-order-edit";
import { useOrderCredit } from "@/hooks/use-customer-credit";
import { usePrimeEditReview } from "./use-prime-edit-review";
import { authedFetch } from "@/lib/authed-fetch";
import { useCloseOrder } from "@/hooks/use-close-order";
import { useAutoSendStatus } from "@/hooks/use-auto-send-status";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";

export interface OrderDetailsModalProps {
    order: Order | null;
    open: boolean;
    onClose: () => void;
    onUpdate: (orderId: string, updates: Partial<Order>, expectedVersion?: number) => Promise<{ success: boolean; error?: string }>;
    onStatusUpdate?: (orderId: string, status: Order["status"], reason?: string, reasonId?: string) => Promise<{ success: boolean; error?: string }>;
    onDelete?: (orderId: string) => Promise<{ success: boolean; error?: string }>;
    checkOrderIdExists?: (orderId: string, excludeId?: string) => Promise<boolean>;
    onOpenTemplatePanel?: (order: Order) => void;
    messageTemplates?: MessageTemplate[];
    /** Where this order sits among the rows on screen, and how to step to its neighbours (wide window only). */
    pager?: OrderWindowPager;
}

export interface OrderWindowPager {
    /** 1-based position in the list on screen. */
    position: number;
    total: number;
    /** Undefined at the first / last row. */
    onPrev?: () => void;
    onNext?: () => void;
}

/** State, data and handlers of OrderDetailsModal; the component and its sections render from this. */
export function useOrderDetailsModel(props: OrderDetailsModalProps) {
    const {
    order: propOrder,
    open,
    onClose,
    onUpdate,
    onStatusUpdate,
    onDelete,
    checkOrderIdExists,
    onOpenTemplatePanel,
    messageTemplates,
    pager,
} = props;
    const [order, setOrder] = useState<Order | null>(propOrder);
    const [isSendingTemplate, setIsSendingTemplate] = useState(false);
    const [showStatusDropdown, setShowStatusDropdown] = useState(false);
    const governorates = getAllGovernorateCodes();
    const isMobile = useIsMobile();
    const { t } = useLanguage();
    const orderStatusLabel = useStatusLabel();
    const { promptUser, PromptComponent } = usePrompt();

    // Sync local state with prop updates
    useEffect(() => {
        setOrder(propOrder);
    }, [propOrder]);

    // Stamps who opened a WhatsApp chat from here; template sends are stamped server-side.
    const recordContact = useRecordContact();

    const { data: creditTaken } = useOrderCredit(order?.id ?? "", open && Number(order?.discount_amount) > 0 && !order?.is_return);

    const {
        isEditing,
        setIsEditing,
        isSaving,
        formData,
        setFormData,
        baseline,
        savedFields,
        startEditing,
        handleEdit,
        handleCancel,
        handleSave,
        changes,
        conflict,
        resolveConflict,
        dismissConflict,
        displayValue,
        updateFormData,
        handleRemoveItem,
        handleReplaceItem,
        handleUpdateItemQuantity,
        handleAddItem,
        handleProductSelect,
        handleItemNote,
        joinedAt,
        discountRule,
        applyDiscountRule,
        credit,
        setOrderTotal,
        showProductPicker,
        setShowProductPicker,
        orderDateError,
    } = useOrderDetailsForm({
        order,
        setOrder,
        onUpdate,
        t,
        // The wide window shows the rule and lets it follow the products; the phone sheet keeps the stored amount.
        discountFollowsItems: !isMobile,
        creditTaken,
    });

    const { hasUnsavedEdits, broughtBack, forgetEdit } = useKeptOrderEdit({ order, open, isEditing, changes, baseline, discountRule, credit, savedFields, startEditing });
    /** Close by a close button: the person is done with the edit, saved or not. */
    const closeByButton = () => {
        forgetEdit();
        onClose();
    };

    const primeEdit = usePrimeEditReview({ order, formData: changes, isEditing, handleSave });

    const {
        isEditingId,
        tempOrderId,
        idError,
        isCheckingId,
        showIdWarning,
        setShowIdWarning,
        idCountdown,
        isSavingId,
        startIdEdit,
        cancelIdEdit,
        handleIdChange,
        initiateIdSave,
        confirmIdSave
    } = useOrderIdEdit({
        order,
        setOrder,
        onUpdate,
        checkOrderIdExists,
        t
    });

    const { splitOrder, isBlacklisted, getBlacklistEntry, addToBlacklist, removeFromBlacklist } = useOrdersContext();
    const { can } = usePermission();
    const canUnblock = can(PERMISSIONS.UNBLOCK_CUSTOMERS);
    const canBlock = can(PERMISSIONS.BLOCK_CUSTOMERS);
    const startOrderConv = useStartOrderConversation();
    const { open: openChat } = useChatStore();
    // Talking about an order in the team chat is Team's (team.chat, round 8).
    const chatAllowed = usePlanFeature("team.chat").allowed;
    const showUpgrade = useUpgradeStore((s) => s.show);
    const [blacklistDialogOpen, setBlacklistDialogOpen] = useState(false);
    const [blacklistDialogMode, setBlacklistDialogMode] = useState<"add" | "remove">("add");
    const {
        activeTab, setActiveTab,
        isUpdatingStatus, handleStatusChangeForm,
        showDeleteConfirm, deleteCountdown, isDeleting,
        handleDeleteClick, handleDeleteConfirm, handleCancelDelete,
        showSplitDialog, setShowSplitDialog, handleSplitOrder,
    } = useOrderDetailsState({
        order,
        open,
        onClose,
        onUpdate,
        onStatusUpdate,
        onDelete,
        splitOrder,
        promptUser,
        t
    });

    // The wide window closes an order through the reason dialog the list uses
    // (reasons, stock and trust lines, Undo), not a free-text prompt.
    // `status` outlives `open`, so the dialog keeps its wording while it closes.
    const [closeDialog, setCloseDialog] = useState<{ status: "cancelled" | "rejected"; open: boolean }>({ status: "cancelled", open: false });
    const closeOrder = useCloseOrder(async (id, status, reason, reasonId) =>
        onStatusUpdate ? onStatusUpdate(id, status, reason, reasonId) : { success: false });

    const handleStatusChange = (newStatus: Order["status"]) => {
        if (!isMobile && (newStatus === "cancelled" || newStatus === "rejected")) {
            setCloseDialog({ status: newStatus, open: true });
            return;
        }
        handleStatusChangeForm(newStatus, setOrder);
    };

    // Quick action buttons config - Complete status list
    const quickActions = [
        {
            status: "new" as Order["status"],
            label: orderStatusLabel("new"),
            icon: ORDER_STATUS_ICONS.new,
            bgColor: "bg-orange-100",
            textColor: "text-orange-900",
            hoverColor: "hover:bg-orange-200",
            borderColor: "border-orange-200",
        },
        {
            status: "pending_checkout" as Order["status"],
            label: orderStatusLabel("pending_checkout"),
            icon: ORDER_STATUS_ICONS.pending_checkout,
            bgColor: "bg-pink-100",
            textColor: "text-pink-900",
            hoverColor: "hover:bg-pink-200",
            borderColor: "border-pink-200",
        },
        {
            status: "contacted" as Order["status"],
            label: orderStatusLabel("contacted"),
            icon: ORDER_STATUS_ICONS.contacted,
            bgColor: "bg-[var(--pastel-yellow)]",
            textColor: "text-amber-900",
            hoverColor: "hover:bg-[var(--pastel-yellow-dark)]",
            borderColor: "border-transparent",
        },
        {
            status: "confirmed" as Order["status"],
            label: orderStatusLabel("confirmed"),
            icon: ORDER_STATUS_ICONS.confirmed,
            bgColor: "bg-[var(--pastel-green)]",
            textColor: "text-green-900",
            hoverColor: "hover:bg-[var(--pastel-green-dark)]",
            borderColor: "border-transparent",
        },
        {
            status: "in_transit" as Order["status"],
            label: orderStatusLabel("in_transit"),
            icon: ORDER_STATUS_ICONS.in_transit,
            bgColor: "bg-blue-100",
            textColor: "text-blue-900",
            hoverColor: "hover:bg-blue-200",
            borderColor: "border-blue-200",
        },
        {
            status: "delivered" as Order["status"],
            label: orderStatusLabel("delivered"),
            icon: ORDER_STATUS_ICONS.delivered,
            bgColor: "bg-[var(--pastel-mint)]",
            textColor: "text-teal-900",
            hoverColor: "hover:bg-[var(--pastel-mint-dark)]",
            borderColor: "border-transparent",
        },
        {
            status: "completed" as Order["status"],
            label: orderStatusLabel("completed"),
            icon: ORDER_STATUS_ICONS.completed,
            bgColor: "bg-green-100",
            textColor: "text-green-900",
            hoverColor: "hover:bg-green-200",
            borderColor: "border-green-200",
        },
        {
            status: "cancelled" as Order["status"],
            label: orderStatusLabel("cancelled"),
            icon: ORDER_STATUS_ICONS.cancelled,
            bgColor: "bg-gray-100",
            textColor: "text-gray-700",
            hoverColor: "hover:bg-gray-200",
            borderColor: "border-gray-200",
        },
        {
            status: "rejected" as Order["status"],
            label: orderStatusLabel("rejected"),
            icon: ORDER_STATUS_ICONS.rejected,
            bgColor: "bg-[var(--pastel-pink)]",
            textColor: "text-rose-900",
            hoverColor: "hover:bg-[var(--pastel-pink-dark)]",
            borderColor: "border-transparent",
        },
        {
            status: "no_response" as Order["status"],
            label: orderStatusLabel("no_response"),
            icon: ORDER_STATUS_ICONS.no_response,
            bgColor: "bg-gray-100",
            textColor: "text-gray-700",
            hoverColor: "hover:bg-gray-200",
            borderColor: "border-gray-200",
        },
        {
            status: "return_pending" as Order["status"],
            label: orderStatusLabel("return_pending"),
            icon: ORDER_STATUS_ICONS.return_pending,
            bgColor: "bg-orange-100",
            textColor: "text-orange-900",
            hoverColor: "hover:bg-orange-200",
            borderColor: "border-orange-200",
        },
        {
            status: "suspended" as Order["status"],
            label: orderStatusLabel("suspended"),
            icon: ORDER_STATUS_ICONS.suspended,
            bgColor: "bg-purple-100",
            textColor: "text-purple-900",
            hoverColor: "hover:bg-purple-200",
            borderColor: "border-purple-200",
        },
    ].filter((action) => offersStatus(action.status, order?.status));

    // Reorder functionality
    const [showCreateOrderModal, setShowCreateOrderModal] = useState(false);
    // ARCH-3: was Record<string, unknown>, which forced an `as any` at the
    // call site. Typed to what CreateOrderModal actually accepts.
    const [orderInitialData, setOrderInitialData] = useState<CreateOrderModalInitialData | null>(null);
    const { createOrder } = useOrderCrud();

    const handleReorder = () => {
        if (!order) return;

        // Prepare customer data from the current order (fresh slate — no items pre-filled)
        const initialData = {
            customer_name: order.customer_name,
            phone: formatPhoneForDisplay(order.phone),
            secondary_phone: formatPhoneForDisplay(order.secondary_phone) || "",
            city: order.city || "",
            address_details: order.address_details || "",
            items: [],
            notes: `Reorder from #${order.order_id}`,
            payment_status: "cod" as const,
            source: order.source || "whatsapp" as const,
        };

        setOrderInitialData(initialData);
        setShowCreateOrderModal(true);
    };

    /**
     * «دز الباقي بعدين» (many-item board, idea 9): the short line leaves this
     * order (the window goes into edit with it gone) and a New order opens for
     * the same customer holding just that line. Nothing is saved until the
     * merchant saves each one, so either can still be dropped.
     */
    const handleSendLineLater = (index: number) => {
        if (!order) return;
        const lines = (isEditing ? formData.items : order.items) ?? [];
        const line = lines[index];
        if (!line) return;
        if (!isEditing) handleEdit();
        handleRemoveItem(index);
        setOrderInitialData({
            customer_name: order.customer_name,
            phone: formatPhoneForDisplay(order.phone),
            secondary_phone: formatPhoneForDisplay(order.secondary_phone) || "",
            city: order.city || "",
            address_details: order.address_details || "",
            items: [line],
            internal_notes: t("manyItems.short.laterNote").replace("{id}", order.order_id),
            delivery_paid_elsewhere: true,
            payment_status: "cod" as const,
            source: order.source || "whatsapp" as const,
        });
        setShowCreateOrderModal(true);
    };














    // Same rule as the card's chat button: the message window when there is something to send from it.
    const { data: sendingStatus } = useAutoSendStatus();
    const opensMessageWindow = (messageTemplates?.length ?? 0) > 0 || sendingStatus?.handSendOn === true;

    return {
        propOrder,
        open,
        onClose,
        closeByButton,
        onUpdate,
        onStatusUpdate,
        onDelete,
        checkOrderIdExists,
        onOpenTemplatePanel,
        messageTemplates,
        opensMessageWindow,
        order,
        setOrder,
        isSendingTemplate,
        setIsSendingTemplate,
        showStatusDropdown,
        setShowStatusDropdown,
        governorates,
        isMobile,
        t,
        orderStatusLabel,
        promptUser,
        PromptComponent,
        recordContact,
        isEditing,
        setIsEditing,
        isSaving,
        formData,
        setFormData,
        handleEdit,
        handleCancel,
        handleSave,
        conflict,
        resolveConflict,
        dismissConflict,
        primeEdit,
        displayValue,
        updateFormData,
        handleRemoveItem,
        handleReplaceItem,
        handleUpdateItemQuantity,
        handleAddItem,
        handleProductSelect,
        handleItemNote,
        joinedAt,
        discountRule,
        applyDiscountRule,
        credit,
        setOrderTotal,
        showProductPicker,
        setShowProductPicker,
        orderDateError,
        isEditingId,
        tempOrderId,
        idError,
        isCheckingId,
        showIdWarning,
        setShowIdWarning,
        idCountdown,
        isSavingId,
        startIdEdit,
        cancelIdEdit,
        handleIdChange,
        initiateIdSave,
        confirmIdSave,
        splitOrder,
        isBlacklisted,
        getBlacklistEntry,
        addToBlacklist,
        removeFromBlacklist,
        can,
        canUnblock,
        canBlock,
        startOrderConv,
        openChat,
        chatAllowed,
        showUpgrade,
        blacklistDialogOpen,
        setBlacklistDialogOpen,
        blacklistDialogMode,
        setBlacklistDialogMode,
        activeTab,
        setActiveTab,
        isUpdatingStatus,
        handleStatusChangeForm,
        showDeleteConfirm,
        deleteCountdown,
        isDeleting,
        handleDeleteClick,
        handleDeleteConfirm,
        handleCancelDelete,
        showSplitDialog,
        setShowSplitDialog,
        handleSplitOrder,
        handleStatusChange,
        closeDialog,
        setCloseDialog,
        closeOrder,
        hasUnsavedEdits,
        broughtBack,
        pager,
        quickActions,
        showCreateOrderModal,
        setShowCreateOrderModal,
        orderInitialData,
        setOrderInitialData,
        createOrder,
        handleReorder,
        handleSendLineLater,
    };
}

/**
 * The part of the details model that needs a loaded order: handlers and the
 * status action rows. Called by OrderDetailsModal after its "no order" guard.
 */
export function buildOrderDetailsActions(m: OrderDetailsModel, order: Order) {
    const { onOpenTemplatePanel, opensMessageWindow, setIsSendingTemplate, isMobile, t, orderStatusLabel, recordContact, startOrderConv, openChat, chatAllowed, showUpgrade, onClose } = m;

    const handleDiscuss = async () => {
        if (!chatAllowed) {
            showUpgrade("team.chat");
            return;
        }
        let convId: string;
        try {
            convId = await startOrderConv.mutateAsync(order.id);
        } catch {
            toast.error(t("chatFail.open"));
            return;
        }
        // The team chat is its own window under the app layout. The order
        // window is a modal dialog: left open, it covers the chat and blocks
        // clicks on it. Hand over to the chat, as the bell's chat link does.
        onClose();
        openChat(convId);
    };

    const handleWhatsApp = () => {
        if (onOpenTemplatePanel && opensMessageWindow) {
            onOpenTemplatePanel(order);
        } else {
            const link = generateWhatsAppLink(
                order.phone,
                `${helloByName(order.customer_name)}، بخصوص طلبك رقم ${order.order_id}`
            );
            window.open(link, "_blank");
            recordContact(order.id);
        }
    };

    const handleSendTemplate = async () => {
        setIsSendingTemplate(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const response = await authedFetch("/api/webhooks/interakt/send", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    // The send endpoint now requires a signed-in caller.
                    ...(session ? { } : {}),
                },
                body: JSON.stringify({ order }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Failed to send template");
            }

            toast.success(t("orderDetail.templateSent"));
        } catch (error) {
            toast.error(t("orderDetail.templateFailed"), error instanceof Error ? error.message : t("common.loadFailedHint"));
        } finally {
            setIsSendingTemplate(false);
        }
    };







    const getStatusBadgeStyle = () => {
        switch (order.status) {
            case "new": return "bg-orange-200 text-orange-900";
            case "contacted": return "bg-[var(--pastel-yellow)] text-amber-900";
            case "confirmed": return "bg-[var(--pastel-green)] text-green-900";
            case "cancelled": return "bg-gray-200 text-gray-700";
            case "in_transit": return "bg-blue-200 text-blue-900";
            case "delivered": return "bg-[var(--pastel-mint)] text-teal-900";
            case "rejected": return "bg-[var(--pastel-pink)] text-rose-900";
            default: return "bg-gray-100 text-gray-700";
        }
    };

    // ROW 1: abandoned/new/contacted | separator | confirmed/in_transit | separator | pending_refund
    const row1Group1 = [
        {
            status: "pending_checkout" as Order["status"],
            label: orderStatusLabel("pending_checkout"),
            icon: ORDER_STATUS_ICONS.pending_checkout,
            bgColor: "bg-pink-100",
            textColor: "text-pink-900",
            hoverColor: "hover:bg-pink-200",
        },
        {
            status: "new" as Order["status"],
            label: orderStatusLabel("new"),
            icon: ORDER_STATUS_ICONS.new,
            bgColor: "bg-orange-100",
            textColor: "text-orange-900",
            hoverColor: "hover:bg-orange-200",
        },
        {
            status: "contacted" as Order["status"],
            label: orderStatusLabel("contacted"),
            icon: ORDER_STATUS_ICONS.contacted,
            bgColor: "bg-[var(--pastel-yellow)]",
            textColor: "text-amber-900",
            hoverColor: "hover:bg-[var(--pastel-yellow-dark)]",
        },
    ].filter((action) => offersStatus(action.status, order.status));

    const row1Group2 = [
        {
            status: "confirmed" as Order["status"],
            label: orderStatusLabel("confirmed"),
            icon: ORDER_STATUS_ICONS.confirmed,
            bgColor: "bg-[var(--pastel-green)]",
            textColor: "text-green-900",
            hoverColor: "hover:bg-[var(--pastel-green-dark)]",
        },
        {
            status: "in_transit" as Order["status"],
            label: orderStatusLabel("in_transit"),
            icon: ORDER_STATUS_ICONS.in_transit,
            bgColor: "bg-blue-100",
            textColor: "text-blue-900",
            hoverColor: "hover:bg-blue-200",
        },
    ];

    const row1Group3 = [
        {
            status: "return_pending" as Order["status"],
            label: orderStatusLabel("return_pending"),
            icon: ORDER_STATUS_ICONS.return_pending,
            bgColor: "bg-orange-100",
            textColor: "text-orange-900",
            hoverColor: "hover:bg-orange-200",
        },
    ];

    // ROW 2: cancelled/rejected/didn't_respond | separator | delivered/completed | separator | pending_order
    const row2Group1 = [
        {
            status: "cancelled" as Order["status"],
            label: orderStatusLabel("cancelled"),
            icon: ORDER_STATUS_ICONS.cancelled,
            bgColor: "bg-gray-100",
            textColor: "text-gray-700",
            hoverColor: "hover:bg-gray-200",
        },
        {
            status: "rejected" as Order["status"],
            label: orderStatusLabel("rejected"),
            icon: ORDER_STATUS_ICONS.rejected,
            bgColor: "bg-[var(--pastel-pink)]",
            textColor: "text-rose-900",
            hoverColor: "hover:bg-[var(--pastel-pink-dark)]",
        },
        {
            status: "no_response" as Order["status"],
            label: orderStatusLabel("no_response"),
            icon: ORDER_STATUS_ICONS.no_response,
            bgColor: "bg-gray-100",
            textColor: "text-gray-700",
            hoverColor: "hover:bg-gray-200",
        },
    ];

    const row2Group2 = [
        {
            status: "delivered" as Order["status"],
            label: orderStatusLabel("delivered"),
            icon: ORDER_STATUS_ICONS.delivered,
            bgColor: "bg-[var(--pastel-mint)]",
            textColor: "text-teal-900",
            hoverColor: "hover:bg-[var(--pastel-mint-dark)]",
        },
        {
            status: "completed" as Order["status"],
            label: orderStatusLabel("completed"),
            icon: ORDER_STATUS_ICONS.completed,
            bgColor: "bg-green-100",
            textColor: "text-green-900",
            hoverColor: "hover:bg-green-200",
        },
    ];

    const row2Group3 = [
        {
            status: "suspended" as Order["status"],
            label: orderStatusLabel("suspended"),
            icon: ORDER_STATUS_ICONS.suspended,
            bgColor: "bg-purple-100",
            textColor: "text-purple-900",
            hoverColor: "hover:bg-purple-200",
        },
    ];

    // Choose content wrapper based on device
    const ContentWrapper = isMobile ? BottomSheetContent : DialogContent;


    return {
        handleDiscuss,
        handleWhatsApp,
        handleSendTemplate,
        getStatusBadgeStyle,
        row1Group1,
        row1Group2,
        row1Group3,
        row2Group1,
        row2Group2,
        row2Group3,
        ContentWrapper,
    };
}

export type OrderDetailsModel = ReturnType<typeof useOrderDetailsModel>;
export type OrderDetailsView = OrderDetailsModel & ReturnType<typeof buildOrderDetailsActions> & { order: Order };
