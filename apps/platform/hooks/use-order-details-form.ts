import { useState, useEffect, useMemo } from "react";
import { Order, OrderItem } from "@/lib/supabase";
import { formatPhoneForDisplay } from "@/lib/order-utils";
import { toast } from "@/hooks/use-toast";
import { getBaseOrderId } from "@/lib/utils";
import { slotToSave } from "@/lib/whatsapp-contact";
import { FUTURE_ORDER_DATE_CODE, isFutureInstant } from "@/lib/order-date-guard";
import { discountForRule, inferDiscountRule, NO_DISCOUNT, type DiscountRule } from "@/lib/orders/discount-rule";
import { discountForTotal, linesForTotal, orderDiscount } from "@/lib/orders/order-total";
import { changedFields, clashingFields, leftWhileEditing, takeFields, withoutFields } from "@/lib/orders/edit-merge";
import type { CustomerReplyReason } from "@/lib/orders/customer-reply-flags";
import { withoutAttention } from "@/lib/prime/status-map";
import { ORDER_CONFLICT_CODE } from "@/lib/order-status-guard";
import { orderRepository } from "@/lib/repositories/order-repository";
import type { OrderEditDraft } from "@/lib/orders/order-edit-draft";
import type { PickedOrderLine } from "@/types/order";
import { addOrJoinLine } from "@/lib/orders/join-lines";

/** Rows that keep moving under a save (sync, colleagues) are tried this often before staff are told. */
const MAX_SAVE_ATTEMPTS = 3;
/** Saving the order's details is the answer to these. */
const PRICE_REVIEW: readonly CustomerReplyReason[] = ["reply_discount_check", "reply_old_price"];

const NO_CHANGES: Partial<Order> = {};

/** The save stopped: someone changed the same fields since Edit was pressed. */
export interface OrderEditConflict {
    /** The row as it is now. */
    fresh: Order;
    /** What staff are about to write. */
    updates: Partial<Order>;
    /** The fields both sides changed. */
    fields: (keyof Order)[];
    /** The order left the shop, or was closed, while the form was open. */
    left: boolean;
}

interface UseOrderDetailsFormProps {
    order: Order | null;
    setOrder: React.Dispatch<React.SetStateAction<Order | null>>;
    onUpdate: (orderId: string, updates: Partial<Order>, expectedVersion?: number) => Promise<{ success: boolean; error?: string; code?: string; data?: Order }>;
    t: (key: string) => string;
    /** The sorry credit the order took (useOrderCredit): part of its discount, but the customer's own. */
    creditTaken?: number;
}

const linesSubtotal = (items: OrderItem[]) => items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

export function useOrderDetailsForm({ order, setOrder, onUpdate, t, creditTaken = 0 }: UseOrderDetailsFormProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [formData, setFormData] = useState<Partial<Order>>({});
    // The row and the form as they were when Edit was pressed: a save sends the difference.
    // The credit with them: `discountRule` is the shop's own discount beside it, so an answer that comes later never counts it twice.
    const [baseline, setBaseline] = useState<{ order: Order; seed: Partial<Order>; credit: number } | null>(null);
    const [conflict, setConflict] = useState<OrderEditConflict | null>(null);
    const [showProductPicker, setShowProductPicker] = useState(false);
    // Field-level error for the order date. Kept out of the toast stream so the
    // merchant sees which control to use, and the rest of the form survives.
    const [orderDateError, setOrderDateError] = useState<string | null>(null);
    // How the discount is meant (round the total, a percent, a fixed amount): it is worked out again when the lines change. null until an edit starts.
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
        setBaseline(null);
        setConflict(null);
        setShowProductPicker(false);
        setOrderDateError(null);
        setDiscountRule(null);
    }, [order?.id]);

    /**
     * What the saved price really takes off the lines, so a price the
     * courier changed survives a line edit (audit OR-8).
     */
    const savedDiscount = !order ? 0 : isAfterSale ? Number(order.discount_amount) || 0 : orderDiscount(order);
    /** The customer's sorry credit inside the discount: it comes off on top of whatever discount the shop agrees. */
    const credit = baseline ? baseline.credit : isAfterSale ? 0 : Math.min(creditTaken, savedDiscount, Number(order?.discount_amount) || 0);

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
    const startEditing = (broughtBack?: Pick<OrderEditDraft, "changes" | "discountRule" | "credit">) => {
        if (!order) return;
        const seed = savedFields();
        const creditBeside = broughtBack?.credit ?? credit;
        setFormData({ ...seed, ...broughtBack?.changes });
        setBaseline({ order, seed, credit: creditBeside });
        setConflict(null);
        setOrderDateError(null);
        const ruleNow = () => inferDiscountRule(savedDiscount - creditBeside, (Number(order.price) || 0) + savedDiscount, Number(order.delivery_fee) || 0);
        setDiscountRule(broughtBack?.discountRule ?? ruleNow());
        setIsEditing(true);
    };
    const handleEdit = () => startEditing();

    const closeForm = () => {
        setIsEditing(false);
        setFormData({});
        setBaseline(null);
        setConflict(null);
        setOrderDateError(null);
    };

    const handleCancel = closeForm;

    /** Only what staff changed since Edit. */
    const changes = useMemo(
        () => (baseline ? changedFields(baseline.order, baseline.seed, formData) : NO_CHANGES),
        [baseline, formData],
    );

    /**
     * Writes `updates` against the row the form was opened on. A newer change
     * to other fields is kept: the save goes on top of it. One to the same
     * fields stops it, and staff choose (`conflict`).
     */
    const save = async (updates: Partial<Order>, base: Order) => {
        let row = base;
        for (let attempt = 1; ; attempt++) {
            // Saving the order is the review its «check the price» flag asked for.
            const saved = { ...updates, ...withoutAttention(row.attention_reasons, PRICE_REVIEW) };
            const result = await onUpdate(base.id, saved, row.version);
            if (result.success) {
                // Use the server-returned data (with fresh updated_at) if available,
                // otherwise fall back to merging the changes into local state
                setOrder((prev) => {
                    if (!prev) return prev;
                    if (result.data) return result.data;
                    return { ...prev, ...saved } as Order;
                });
                closeForm();
                toast.success(t("toast.orderUpdated"), t("toast.orderUpdatedDesc"));
                return;
            }
            if (result.code === FUTURE_ORDER_DATE_CODE) {
                // Stay in edit mode with every edit intact; only the date is wrong.
                setOrderDateError(t("orderDetail.futureDateBlocked"));
                return;
            }
            const fresh = result.code === ORDER_CONFLICT_CODE ? await orderRepository.findById(base.id) : null;
            if (!fresh || attempt >= MAX_SAVE_ATTEMPTS) {
                toast.error(t("toast.saveFailed"), result.error || t("orderDetail.saveFailed"));
                return;
            }
            const fields = clashingFields(base, fresh, updates);
            if (fields.length > 0) {
                setConflict({ fresh, updates, fields, left: leftWhileEditing(base, fresh) });
                return;
            }
            row = fresh;
        }
    };

    /** Runs one save with the button busy and every failure said. */
    const saving = async (run: () => Promise<void>) => {
        setIsSaving(true);
        try {
            await run();
        } catch (err) {
            console.error("Save failed with exception:", err);
            toast.error(t("toast.saveFailed"), err instanceof Error ? err.message : t("orderDetail.saveFailed"));
        } finally {
            setIsSaving(false);
        }
    };

    const handleSave = async () => {
        if (!baseline) return;
        const base = baseline.order;
        const updates = { ...changes };

        // An order cannot have been placed in the future — postponing is
        // `scheduled_date`. The database enforces this too
        // (trg_orders_created_at_not_future); failing it here first keeps
        // the round trip, and the message points at the right control.
        if (updates.created_at && isFutureInstant(updates.created_at)) {
            setOrderDateError(t("orderDetail.futureDateBlocked"));
            return;
        }
        // Preserve the original date so UI can show "date edited" badge
        if (updates.created_at && !base.original_created_at) updates.original_created_at = base.created_at;
        // A cleared date field is no new order date.
        if (!updates.created_at) delete updates.created_at;

        // Keep the WhatsApp designation consistent with the numbers being
        // saved: clearing the designated number drops it (or the write fails
        // `orders_whatsapp_slot_has_number_check`), and a designation this
        // form could not see is left untouched rather than overwritten.
        const slot = slotToSave(
            { phone: base.phone, secondary_phone: base.secondary_phone, whatsapp_contact_slot: base.whatsapp_contact_slot },
            formData,
        );
        if (slot === undefined || slot === base.whatsapp_contact_slot) delete updates.whatsapp_contact_slot;
        else updates.whatsapp_contact_slot = slot;

        if (Object.keys(updates).length === 0 && !PRICE_REVIEW.some((r) => base.attention_reasons?.includes(r))) {
            closeForm();
            return;
        }
        await saving(() => save(updates, base));
    };

    /** The clash is settled: keep the newer values for those fields, or write ours over them. */
    const resolveConflict = async (keep: "theirs" | "mine") => {
        if (!conflict || !baseline) return;
        const { fresh, updates, fields } = conflict;
        setConflict(null);
        if (keep === "mine") {
            setBaseline({ ...baseline, order: fresh });
            await saving(() => save(updates, fresh));
            return;
        }
        const rest = withoutFields(updates, fields);
        if (Object.keys(rest).length === 0) {
            setOrder(fresh);
            closeForm();
            return;
        }
        setFormData((prev) => takeFields(prev, fresh, fields));
        setBaseline({ ...baseline, order: fresh, seed: takeFields(baseline.seed, fresh, fields) });
        await saving(() => save(rest, fresh));
    };

    const updateFormData = (key: string, value: unknown) => {
        if (key === "created_at") setOrderDateError(null);
        // A Prime area belongs to one governorate: changing it drops the pick.
        setFormData((prev) => ({ ...prev, [key]: value, ...(key === "city" && value !== prev.city ? { prime_district: null } : {}) }));
    };

    /**
     * The money fields for a set of lines. Under a rule the shop's discount
     * follows the lines and the customer's credit comes off beside it; without
     * one only the price moves and the stored discount stays. `form` is the
     * edit as it stands, for its delivery: rounding is of the whole total.
     */
    const moneyFor = (items: OrderItem[], storedDiscount: number, rule: DiscountRule | null, form: Partial<Order>): Partial<Order> => {
        const subtotal = linesSubtotal(items);
        if (!rule) return { price: Math.max(0, subtotal - storedDiscount) };
        const discount = Math.min(subtotal, discountForRule(rule, subtotal, Number(form.delivery_fee ?? order?.delivery_fee) || 0) + credit);
        return { discount_amount: discount, price: subtotal - discount };
    };

    /** Replace the lines and bring the price (and a rule's discount) with them. */
    const setItems = (change: (items: OrderItem[]) => OrderItem[]) => {
        if (!order) return;
        setFormData((prev) => {
            const items = change([...((prev.items || order.items || []) as OrderItem[])]);
            if (isAfterSale) return { ...prev, items };
            return { ...prev, items, ...moneyFor(items, Number(prev.discount_amount) || 0, discountRule, prev) };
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
        setFormData((prev) => ({ ...prev, ...moneyFor((prev.items || order.items || []) as OrderItem[], 0, rule, prev) }));
    };

    /** The delivery the customer pays; a total that is kept round is rounded again with it. */
    const setDeliveryFee = (fee: number) => {
        if (!order || isAfterSale) return;
        setFormData((prev) => {
            const next = { ...prev, delivery_fee: fee };
            if (discountRule?.kind !== "round") return next;
            return { ...next, ...moneyFor((prev.items || order.items || []) as OrderItem[], 0, discountRule, next) };
        });
    };

    /**
     * The total typed by hand (delivery included). Lower than the products is
     * a discount; higher raises the product prices and drops any discount.
     * It is what the customer pays, so the sale itself is that and their credit.
     */
    const setOrderTotal = (toPay: number, delivery: number) => {
        if (!order || isAfterSale) return;
        const wanted = toPay + credit;
        const items = (formData.items || order.items || []) as OrderItem[];
        const subtotal = linesSubtotal(items);
        if (wanted - delivery > subtotal) {
            const raised = linesForTotal(items, wanted - delivery);
            setDiscountRule(NO_DISCOUNT);
            setFormData((prev) => ({ ...prev, items: raised, ...moneyFor(raised, 0, NO_DISCOUNT, prev) }));
        } else {
            applyDiscountRule({ kind: "amount", amount: discountForTotal(wanted, subtotal, delivery) });
        }
    };

    return {
        isEditing,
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
        dismissConflict: () => setConflict(null),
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
        setDeliveryFee,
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
