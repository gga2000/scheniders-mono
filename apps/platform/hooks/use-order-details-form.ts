import { useState, useEffect } from "react";
import { Order, OrderItem } from "@/lib/supabase";
import { formatPhoneForDisplay } from "@/lib/order-utils";
import { toast } from "@/hooks/use-toast";
import { getBaseOrderId } from "@/lib/utils";
import { slotToSave } from "@/lib/whatsapp-contact";
import { FUTURE_ORDER_DATE_CODE, isFutureInstant } from "@/lib/order-date-guard";
import { discountForRule, inferDiscountRule, NO_DISCOUNT, type DiscountRule } from "@/lib/orders/discount-rule";
import { discountForTotal, linesForTotal, orderDiscount } from "@/lib/orders/order-total";
import { OFFER_CHECK } from "@/lib/orders/offer-check";
import { withoutAttention } from "@/lib/prime/status-map";
import type { OrderEditDraft, OrderEditSeed } from "@/lib/orders/order-edit-draft";
import type { PickedOrderLine } from "@/types/order";
import { addOrJoinLine } from "@/lib/orders/join-lines";

interface UseOrderDetailsFormProps {
    order: Order | null;
    setOrder: React.Dispatch<React.SetStateAction<Order | null>>;
    onUpdate: (orderId: string, updates: Partial<Order>) => Promise<{ success: boolean; error?: string; code?: string; data?: Order }>;
    t: (key: string) => string;
    /**
     * The wide order window: the discount follows a rule (round the total, a
     * percent, a fixed amount) and is worked out again when the lines change.
     * Without it the stored amount stays as it is, as the phone sheet expects.
     */
    discountFollowsItems?: boolean;
}

const linesSubtotal = (items: OrderItem[]) => items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

export function useOrderDetailsForm({ order, setOrder, onUpdate, t, discountFollowsItems = false }: UseOrderDetailsFormProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [formData, setFormData] = useState<Partial<Order>>({});
    const [showProductPicker, setShowProductPicker] = useState(false);
    // Field-level error for the order date. Kept out of the toast stream so the
    // merchant sees which control to use, and the rest of the form survives.
    const [orderDateError, setOrderDateError] = useState<string | null>(null);
    /** What the form held when editing began, and for which order: what differs from it is waiting to be saved. */
    const [editSeed, setEditSeed] = useState<OrderEditSeed | null>(null);
    // null = no rule: the discount is the stored amount, untouched by line edits.
    const [discountRule, setDiscountRule] = useState<DiscountRule | null>(null);

    /**
     * A refund or replacement order's money is not its lines' value (a refund
     * is below zero, a replacement is new items less the old ones' credit): it
     * moves only through its own amount box, never with the lines.
     */
    const isAfterSale = Boolean(order?.is_return || order?.is_replacement);

    // Reset form state when order changes to prevent showing stale data
    useEffect(() => {
        setIsEditing(false);
        setFormData({});
        setShowProductPicker(false);
        setOrderDateError(null);
        setDiscountRule(null);
        setEditSeed(null);
    }, [order?.id]);

    /** What the discount on the saved order takes off its lines, so a price the courier changed survives a line edit (audit OR-8). */
    const savedDiscount = !order ? 0 : isAfterSale ? Number(order.discount_amount) || 0 : orderDiscount(order);

    /** The form's fields for the order as it is saved now. */
    const savedFields = (): Partial<Order> => {
        if (!order) return {};
        return {
            customer_name: order.customer_name,
            phone: formatPhoneForDisplay(order.phone),
            secondary_phone: formatPhoneForDisplay(order.secondary_phone) || "",
            city: order.city || "",
            governorate_code: order.governorate_code || "",
            address_details: order.address_details || "",
            notes: order.notes || "",
            internal_notes: order.internal_notes || "",
            price: order.price,
            discount_amount: savedDiscount,
            payment_status: order.payment_status || "cod",
            delivery_slot: order.delivery_slot || undefined,
            is_gift: order.is_gift ?? false,
            prime_district: order.prime_district ?? null,
            delivery_order_id: order.delivery_order_id || "",
            // Sold above its lines: the lines carry that price, so an edit keeps it.
            items: isAfterSale ? [...(order.items ?? [])] : linesForTotal(order.items ?? [], Number(order.price) || 0),
            created_at: order.created_at,
            scheduled_date: order.scheduled_date ?? null,
        };
    };

    /** Start editing; `broughtBack` is an earlier edit of this order whose page was gone before it was saved. */
    const startEditing = (broughtBack?: Pick<OrderEditDraft, "changes" | "discountRule">) => {
        if (!order) return;
        const seed = savedFields();
        setEditSeed({ orderId: order.id, values: seed });
        setFormData({ ...seed, ...broughtBack?.changes });
        setOrderDateError(null);
        const ruleNow = () => inferDiscountRule(savedDiscount, (Number(order.price) || 0) + savedDiscount, Number(order.delivery_fee) || 0);
        setDiscountRule(discountFollowsItems ? broughtBack?.discountRule ?? ruleNow() : null);
        setIsEditing(true);
    };
    const handleEdit = () => startEditing();

    const handleCancel = () => {
        setIsEditing(false);
        setFormData({});
        setOrderDateError(null);
    };

    const handleSave = async () => {
        if (!order) return;
        setIsSaving(true);

        try {
            const dataToSave = { ...formData };

            // An order cannot have been placed in the future — postponing is
            // `scheduled_date`. The database enforces this too
            // (trg_orders_created_at_not_future); failing it here first keeps
            // the round trip, and the message points at the right control.
            if (
                dataToSave.created_at &&
                dataToSave.created_at !== order.created_at &&
                isFutureInstant(dataToSave.created_at)
            ) {
                setOrderDateError(t("orderDetail.futureDateBlocked"));
                return;
            }

            // Only send scheduled_date if it changed, so an untouched schedule
            // does not write an audit line on every save.
            if ((dataToSave.scheduled_date ?? null) === (order.scheduled_date ?? null)) {
                delete (dataToSave as Record<string, unknown>).scheduled_date;
            }

            // Only send created_at if it was actually changed
            if (dataToSave.created_at && dataToSave.created_at !== order.created_at) {
                // Preserve the original date so UI can show "date edited" badge
                if (!order.original_created_at) {
                    dataToSave.original_created_at = order.created_at;
                }
            } else {
                delete (dataToSave as Record<string, unknown>).created_at;
            }

            // Keep the WhatsApp designation consistent with the numbers being
            // saved: clearing the designated number drops it (or the write fails
            // `orders_whatsapp_slot_has_number_check`), and a designation this
            // form could not see is left untouched rather than overwritten.
            const slot = slotToSave(
                { phone: order.phone, secondary_phone: order.secondary_phone, whatsapp_contact_slot: order.whatsapp_contact_slot },
                dataToSave,
            );
            if (slot === undefined) {
                delete (dataToSave as Record<string, unknown>).whatsapp_contact_slot;
            } else {
                dataToSave.whatsapp_contact_slot = slot;
            }

            // Saving the order is the review its «check the offer price» flag asked for.
            Object.assign(dataToSave, withoutAttention(order.attention_reasons, [OFFER_CHECK]));

            // Remove read-only fields that should never be updated
            delete (dataToSave as Record<string, unknown>).updated_at;
            delete (dataToSave as Record<string, unknown>).id;

            const result = await onUpdate(order.id, dataToSave);

            if (result.success) {
                // Use the server-returned data (with fresh updated_at) if available,
                // otherwise fall back to merging form data into local state
                setOrder((prev) => {
                    if (!prev) return prev;
                    if (result.data) return result.data;
                    return { ...prev, ...dataToSave } as Order;
                });
                setIsEditing(false);
                setFormData({});
                setOrderDateError(null);
                toast.success(t("toast.orderUpdated"), t("toast.orderUpdatedDesc"));
            } else if (result.code === FUTURE_ORDER_DATE_CODE) {
                // Stay in edit mode with every edit intact; only the date is wrong.
                setOrderDateError(t("orderDetail.futureDateBlocked"));
            } else {
                toast.error(t("toast.saveFailed"), result.error || t("orderDetail.saveFailed"));
            }
        } catch (err) {
            console.error("Save failed with exception:", err);
            toast.error(t("toast.saveFailed"), err instanceof Error ? err.message : t("orderDetail.saveFailed"));
        } finally {
            setIsSaving(false);
        }
    };

    const displayValue = (key: keyof Order) => {
        if (!order) return undefined;
        if (isEditing && key in formData) {
            return formData[key];
        }
        return order[key];
    };

    const updateFormData = (key: string, value: unknown) => {
        if (key === "created_at") setOrderDateError(null);
        // A Prime area belongs to one governorate: changing it drops the pick.
        setFormData((prev) => ({ ...prev, [key]: value, ...(key === "city" && value !== prev.city ? { prime_district: null } : {}) }));
    };

    /**
     * The money fields for a set of lines. Under a rule the discount follows the
     * lines; without one only the price moves and the stored discount stays.
     */
    const moneyFor = (items: OrderItem[], storedDiscount: number, rule: DiscountRule | null): Partial<Order> => {
        const subtotal = linesSubtotal(items);
        if (!rule) return { price: Math.max(0, subtotal - storedDiscount) };
        const discount = discountForRule(rule, subtotal, Number(order?.delivery_fee) || 0);
        return { discount_amount: discount, price: Math.max(0, subtotal - discount) };
    };

    /** Replace the lines and bring the price (and a rule's discount) with them. */
    const setItems = (change: (items: OrderItem[]) => OrderItem[]) => {
        if (!order) return;
        setFormData((prev) => {
            const items = change([...((prev.items || order.items || []) as OrderItem[])]);
            if (isAfterSale) return { ...prev, items };
            return { ...prev, items, ...moneyFor(items, Number(prev.discount_amount) || 0, discountRule) };
        });
    };

    const handleRemoveItem = (indexToRemove: number) => {
        setItems((items) => items.filter((_, idx) => idx !== indexToRemove));
    };

    /** Put another line in a line's place (a short size swapped for one on the shelf), keeping its spot in the list. */
    const handleReplaceItem = (index: number, line: OrderItem) => {
        setItems((items) => items.map((item, idx) => (idx === index ? line : item)));
    };

    const handleUpdateItemQuantity = (index: number, newQuantity: number) => {
        if (newQuantity < 1) return;
        setItems((items) => {
            items[index] = { ...items[index], quantity: newQuantity };
            return items;
        });
    };

    const handleAddItem = () => {
        setShowProductPicker(true);
    };

    /** The line that just grew instead of being added again (idea 7), for a short «زدنا الكمية». */
    const [joinedAt, setJoinedAt] = useState<number | null>(null);
    useEffect(() => {
        if (joinedAt === null) return;
        const timer = setTimeout(() => setJoinedAt(null), 2500);
        return () => clearTimeout(timer);
    }, [joinedAt]);

    const handleProductSelect = (product: PickedOrderLine) => {
        if (!order) return;
        // The picker hands several lines one after another: each joins the lines as they are by then.
        setItems((items) => addOrJoinLine(items, product).lines);
        setJoinedAt(addOrJoinLine((formData.items || order.items || []) as OrderItem[], product).joinedAt);
    };

    /** The shop's word on one line (idea 19); an empty note takes it off. */
    const handleItemNote = (index: number, note: string) => {
        if (!order) return;
        // Words, not goods: the money stays exactly as it is.
        setFormData((prev) => ({
            ...prev,
            items: ((prev.items || order.items || []) as OrderItem[]).map((item, idx) => {
                if (idx !== index) return item;
                const next = { ...item };
                if (note.trim()) next.note = note;
                else delete next.note;
                return next;
            }),
        }));
    };

    /** Choose how the discount is meant; it is worked out for the lines as they are now. */
    const applyDiscountRule = (rule: DiscountRule) => {
        if (!order || isAfterSale) return;
        setDiscountRule(rule);
        setFormData((prev) => ({ ...prev, ...moneyFor((prev.items || order.items || []) as OrderItem[], 0, rule) }));
    };

    /**
     * The total typed by hand (delivery included). Lower than the products is
     * a discount; higher raises the product prices and drops any discount.
     */
    const setOrderTotal = (wanted: number, delivery: number) => {
        if (!order || isAfterSale) return;
        const items = (formData.items || order.items || []) as OrderItem[];
        const subtotal = linesSubtotal(items);
        if (wanted - delivery > subtotal) {
            const raised = linesForTotal(items, wanted - delivery);
            setDiscountRule(NO_DISCOUNT);
            setFormData((prev) => ({ ...prev, items: raised, ...moneyFor(raised, 0, NO_DISCOUNT) }));
        } else {
            applyDiscountRule({ kind: "amount", amount: discountForTotal(wanted, subtotal, delivery) });
        }
    };

    return {
        isEditing,
        setIsEditing,
        isSaving,
        formData,
        setFormData,
        editSeed,
        savedFields,
        startEditing,
        handleEdit,
        handleCancel,
        handleSave,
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
        setOrderTotal,
        showProductPicker,
        setShowProductPicker,
        orderDateError,
    };
}

interface UseOrderIdEditProps {
    order: Order | null;
    setOrder: React.Dispatch<React.SetStateAction<Order | null>>;
    onUpdate: (orderId: string, updates: Partial<Order>) => Promise<{ success: boolean; error?: string; data?: Order }>;
    checkOrderIdExists?: (orderId: string, excludeId?: string) => Promise<boolean>;
    t: (key: string) => string;
}

export function useOrderIdEdit({ order, setOrder, onUpdate, checkOrderIdExists, t }: UseOrderIdEditProps) {
    const [isEditingId, setIsEditingId] = useState(false);
    const [tempOrderId, setTempOrderId] = useState("");
    const [idError, setIdError] = useState<string | null>(null);
    const [isCheckingId, setIsCheckingId] = useState(false);
    const [showIdWarning, setShowIdWarning] = useState(false);
    const [idCountdown, setIdCountdown] = useState(5);
    const [isSavingId, setIsSavingId] = useState(false);

    useEffect(() => {
        let timer: NodeJS.Timeout;
        if (showIdWarning && idCountdown > 0) {
            timer = setTimeout(() => setIdCountdown(prev => prev - 1), 1000);
        }
        return () => clearTimeout(timer);
    }, [showIdWarning, idCountdown]);

    const startIdEdit = () => {
        if (!order) return;
        setTempOrderId(getBaseOrderId(order.order_id || ""));
        setIdError(null);
        setIsEditingId(true);
    };

    const cancelIdEdit = () => {
        setIsEditingId(false);
        setTempOrderId("");
        setIdError(null);
    };

    const handleIdChange = (val: string) => {
        setTempOrderId(val);
        setIdError(null);

        if (!val.trim()) {
            setIdError(t("orderDetail.idEmpty"));
            return;
        }
    };

    useEffect(() => {
        if (!tempOrderId.trim() || !checkOrderIdExists || tempOrderId === order?.order_id) {
            return;
        }

        const timer = setTimeout(async () => {
            setIsCheckingId(true);
            try {
                if (await checkOrderIdExists(tempOrderId, order?.id)) {
                    setIdError(t("orderDetail.idExists"));
                }
            } catch {
                // Could not check (expired session, network): show no verdict.
                // The rename itself still runs the server's uniqueness check.
            } finally {
                setIsCheckingId(false);
            }
        }, 500);

        return () => clearTimeout(timer);
    }, [tempOrderId, checkOrderIdExists, order?.id, order?.order_id, t]);

    const initiateIdSave = () => {
        if (idError || !tempOrderId.trim()) return;
        if (order && tempOrderId === order.order_id) {
            setIsEditingId(false);
            return;
        }
        setShowIdWarning(true);
        setIdCountdown(5);
    };

    const confirmIdSave = async () => {
        if (!order || !onUpdate) return;

        setIsSavingId(true);
        const result = await onUpdate(order.id, { order_id: tempOrderId } as Partial<Order>);
        setIsSavingId(false);

        if (result.success) {
            setOrder(prev => {
                if (!prev) return prev;
                if (result.data) return result.data;
                return { ...prev, order_id: tempOrderId };
            });
            setShowIdWarning(false);
            setIsEditingId(false);
        } else {
            toast.error(t("toast.updateFailed"), result.error || t("toast.updateIdFailedDesc"));
            setShowIdWarning(false);
        }
    };

    return {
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
    };
}
