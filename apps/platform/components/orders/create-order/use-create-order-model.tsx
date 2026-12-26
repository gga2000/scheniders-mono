"use client";

import { useState, useEffect, useEffectEvent, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { creditPhone } from "@/lib/customer-credit";
import { calculateTotal, normalizeIraqiPhone, phoneIssue, validatePhoneDetailed, type OrderFormData, type PhoneIssue, type ValidationErrors } from "@/lib/order-utils";
import type { OrderItem } from "@/lib/supabase";
import type { CreateOrderInput, CreateOrderResult, OrderSource, PickedOrderLine, TakeKind } from "@/types/order";
import { addOrJoinLine } from "@/lib/orders/join-lines";
import { useAuth } from "@/components/auth/auth-provider";
import { checkOrderLimitsAction } from "@/app/actions/orders";
import { limitMessage } from "./limit-message";
import { toast } from "@/hooks/use-toast";
import { MessageCircle, Instagram, Store, MoreHorizontal } from "lucide-react";
import type { BlacklistEntry } from "@/hooks/use-order-auxiliary";
import { useCreditCard } from "@/hooks/use-customer-credit";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { findStockShortfalls, type StockShortfall } from "@/lib/orders/stock-shortfall";
import { useGroupedPhoneInput } from "@/hooks/use-grouped-phone-input";
import { routeCreateOrderDate } from "@/lib/order-date-guard";
import { useLanguage } from "@/hooks/use-language";
import { primeDistrictOfOrder, type PrimeDistrict } from "@/lib/prime/district";
import { authedFetch } from "@/lib/authed-fetch";
import { appendSpoken } from "@/lib/voice/speech-text";
import type { VoiceOrder } from "@/lib/voice/order-from-voice";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";
import { MESSAGE_ORDER_MAX_CHARS } from "@/lib/orders/message-order-limits";
import { VOICE_ORDER_DAILY_LIMIT, VOICE_ORDER_MAX_SECONDS } from "@/lib/voice/voice-order-limits";
import { GEMINI_REFUSAL_MESSAGE_KEY, geminiRefusalCode, readGeminiRefusal } from "@/lib/gemini-refusal";
import { filledFields, NO_FILL, type AutoFill, type FillSource } from "./fill-effect";
import { orderCatalogue, withNewLines, withVoiceLines, type ReadLinesFill } from "@/lib/orders/order-catalogue";
import type { OrderReadSource } from "@/lib/orders/order-read";
import type { DeliverySlot } from "@/lib/orders/delivery-slot";
import { ScreenshotOrderSchema } from "@/lib/orders/screenshot-order";
import { readPhoneMessage } from "@/lib/orders/read-phone-message";
import { clearCreateOrderDraft, clearCreateOrderDraftIf, createOrderDraftKey, draftHasContent, readCreateOrderDraft, writeCreateOrderDraft, type CreateOrderDraft } from "@/lib/orders/create-order-draft";
import { isOrderDraftsFull, type SavedOrderDraft } from "@/lib/orders/order-drafts";
import type { SentBasket } from "@/lib/orders/basket-list";
import { basketIdOfKey, basketOrderKey } from "@scheniders/shared/basket-link";
import { useOrderDraftActions, useOrderDrafts } from "@/hooks/use-order-drafts";
import { useTypedDelivery, saidDelivery } from "./use-typed-delivery";
import { useAgreedTotal } from "./use-agreed-total";
import { useOrderStore } from "@/store/use-order-store";
import { reportOrderError } from "@/lib/order-telemetry";
import { planLimitOf } from "@/lib/plan-limit-reply";
import { planAllowanceKey } from "@/hooks/use-plan-allowance";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { useErrorText } from "@/hooks/use-error-text";

// TikTok icon component
export const TikTokIcon = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
    </svg>
);
/** Prefill accepted by the create-order modal, exported so callers can type
 *  their own state instead of casting at the call site. */
export type CreateOrderModalInitialData = Partial<
    OrderFormData & {
        secondary_phone?: string;
        source?: OrderSource;
        order_id?: string;
        /** The rest of an order that is already on its way: its customer pays the delivery there, so this one starts without. */
        delivery_paid_elsewhere?: boolean;
    }
>;
export interface CreateOrderModalProps {
    open: boolean;
    onClose: () => void;
    onCreate: (orderData: CreateOrderInput) => Promise<CreateOrderResult>;
    checkOrderIdExists?: (orderId: string) => Promise<boolean>;
    initialData?: CreateOrderModalInitialData;
    getBlacklistEntry?: (phone: string) => BlacklistEntry | null;
    /** Given only while the blocked list could not be read: the window says so and offers this. */
    onRetryBlacklist?: () => void;
}
export const ORDER_SOURCES = [
    { id: "whatsapp", labelKey: "orders.create.srcWhatsapp", icon: MessageCircle, color: "text-green-600" },
    { id: "meta", labelKey: "orders.source.meta", icon: Instagram, color: "text-pink-600" },
    { id: "tiktok", labelKey: "orders.create.srcTiktok", icon: TikTokIcon, color: "text-gray-800 dark:text-foreground" },
    { id: "shop", labelKey: "orders.create.srcShop", icon: Store, color: "text-amber-600" },
    { id: "other", labelKey: "orders.source.other", icon: MoreHorizontal, color: "text-gray-500" },
];
export type OrderType = "delivery" | "shop" | "take";
export type TakePricing = "free" | "set";

/** What a stock warning was about: with the same lines and counts the next press of create goes ahead. */
export const stockKeyOf = (items: readonly OrderItem[]): string =>
    JSON.stringify(items.filter((item) => item.name.trim()).map((item) => [item.product_id, item.variant_id, !!item.is_open_box, item.quantity]));

/** What a reader («احجي الطلب», a chat screenshot) gives the form. */
interface OrderFill {
    customer_name: string;
    phone: string;
    secondary_phone: string;
    city: string;
    address: string;
    notes: string;
    internal_notes: string;
    payment: "cod" | "prepaid" | "";
    delivery: DeliverySlot | "";
    source: OrderReadSource | "";
    /**
     * The order's lines with the products read: the screenshot adds the ones
     * the order lacks (withNewLines); voice also sets a quantity said for one
     * it has (withVoiceLines, audit E-08).
     */
    withLines: (have: OrderItem[]) => ReadLinesFill;
    /** Why each phone read is not an Iraqi mobile, by the rule Create checks; null when it is one. */
    phoneIssue: PhoneIssue | null;
    secondaryPhoneIssue: PhoneIssue | null;
}

/** A read's notes after what is there, and not again when they are there already (the same chat read twice). */
function appendRead(have: string, read: string): string {
    const words = read.trim();
    return words.length > 0 && have.includes(words) ? have : appendSpoken(have, words);
}

/**
 * What a fill did with the phones it read, so the merchant hears the one
 * thing that matters (sayFillPhones).
 */
interface FillPhones {
    /** The main phone it wrote is not an Iraqi mobile: Create refuses it until it is fixed. */
    phoneWrong: boolean;
    /** The second phone it wrote is not one: a warning, Create still goes ahead. */
    secondaryWrong: boolean;
    /** Numbers read that were not written, because they are not mobiles and the field already held one. */
    kept: string[];
}

/** What a fill did: its phones, and whether it wrote any field (false when the form already had all it read). */
interface FillOutcome extends FillPhones {
    filled: boolean;
}

/** A number read that is not an Iraqi mobile never replaces one that is: the merchant's own (or prefilled) number stays. */
function keepsHeld(held: string, issue: PhoneIssue | null): boolean {
    return issue !== null && validatePhoneDetailed(held).isValid;
}

/**
 * A draft's content, without when it was written: two equal fingerprints are
 * the same order. Delivery that follows the shop (its price, whether it is
 * added) is left out: the shop changing its rule is not the merchant changing
 * this order. Keys are sorted, since a draft read back from the database
 * (jsonb) does not keep the order the form wrote them in.
 */
function draftFingerprint(draft: CreateOrderDraft): string {
    const said = saidDelivery(draft);
    const mine = {
        ...draft,
        ...said,
        savedAt: 0,
        deliveryFee: said.deliveryFeeTyped ? draft.deliveryFee : null,
        includeDeliveryFee: said.deliveryPicked ? draft.includeDeliveryFee : null,
    };
    return JSON.stringify(mine, (_key, value: unknown) =>
        value !== null && typeof value === "object" && !Array.isArray(value)
            ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
            : value);
}

/** A basket this form was just sent as, and how its chat went: it opened, the browser kept its tab shut, or there is no phone to open one for. */
export interface SentBasketCard {
    basket: SentBasket;
    chat: "opened" | "blocked" | "none";
}

/** What each reader says of its answer. Whole names: a page is sent only the texts its code names (lib/page-texts.ts). */
const READER_TEXTS = {
    voice: { limit: "voice.order.limit", failed: "voice.order.failed", nothing: "voice.order.nothing", unchanged: "voice.order.unchanged", filled: "voice.order.filled" },
    paste: { limit: "paste.order.limit", failed: "paste.order.failed", nothing: "paste.order.nothing", unchanged: "paste.order.unchanged", filled: "paste.order.filled" },
} as const;

/** State, data and handlers of CreateOrderModal; the component and its sections render from this. */
export function useCreateOrderModel(props: CreateOrderModalProps) {
    const {
    open,
    onClose,
    onCreate,
    checkOrderIdExists,
    initialData,
    getBlacklistEntry,
    onRetryBlacklist,
} = props;
    const { t, language } = useLanguage();
    const readable = useErrorText();
    const router = useRouter();
    const { session, tenantId, user } = useAuth();
    const queryClient = useQueryClient();
    const showUpgrade = useUpgradeStore((st) => st.show);
    const [limitWarning, setLimitWarning] = useState<string | null>(null);
    const [limitBlocked, setLimitBlocked] = useState<string | null>(null);
    const [orderType, setOrderType] = useState<OrderType>("delivery");
    // Stock taken in person: who it is for, who took it, and whether it is free or paid.
    const [takeKind, setTakeKind] = useState<TakeKind>("staff");
    const [takenBy, setTakenBy] = useState("");
    const [takePricing, setTakePricing] = useState<TakePricing>("free");
    const [formData, setFormData] = useState<OrderFormData & { secondary_phone?: string; source?: OrderSource; order_id?: string }>({
        customer_name: initialData?.customer_name || "",
        phone: initialData?.phone || "",
        secondary_phone: initialData?.secondary_phone || "",
        city: initialData?.city || "",
        address_details: initialData?.address_details || "",
        items: initialData?.items || [],
        notes: initialData?.notes || "",
        internal_notes: initialData?.internal_notes || "",
        delivery_slot: initialData?.delivery_slot,
        is_gift: initialData?.is_gift ?? false,
        payment_status: initialData?.payment_status || "cod",
        source: initialData?.source || "whatsapp",
        order_id: "",
    });
    // The form as it is now, for a voice or screenshot read that answers
    // seconds after it was asked (the merchant may have typed meanwhile).
    const latestForm = useRef(formData);
    useEffect(() => {
        latestForm.current = formData;
    }, [formData]);
    const [errors, setErrors] = useState<ValidationErrors>({});
    const [isCreating, setIsCreating] = useState(false);
    /** «دزها سلة للزبون» is saving this form as a basket. */
    const [sendingBasket, setSendingBasket] = useState(false);
    /** While the form is on its way to the server it neither closes nor turns into another order. */
    const busy = isCreating || sendingBasket;
    /** The basket just sent, shown over the window. */
    const [sentBasket, setSentBasket] = useState<SentBasketCard | null>(null);
    /** Whether the form shows a basket opened from the «السلال» list. */
    const [basketOpened, setBasketOpened] = useState(false);
    const { products } = useProductsCrud();
    // Set when the items need more than is free to sell. Pressing again with
    // the same items goes ahead (a warning, not a block); changing them asks again.
    const [stockWarning, setStockWarning] = useState<{ items: string; shortfalls: StockShortfall[]; asked: "order" | "basket" } | null>(null);
    const [showProductPicker, setShowProductPicker] = useState(false);
    const [discount, setDiscount] = useState(0);
    // Sorry credit waiting on the typed number: it comes off by itself, apart
    // from the discount staff give. It is read afresh, never kept in a draft.
    const { data: creditCard } = useCreditCard(formData.phone, open && orderType !== "take");
    /** The number whose credit staff chose to leave for another time. */
    const [creditSkippedFor, setCreditSkippedFor] = useState<string | null>(null);
    const [orderIdStatus, setOrderIdStatus] = useState<"idle" | "checking" | "available" | "exists">("idle");
    const [isCheckingId, setIsCheckingId] = useState(false);
    const subtotal = calculateTotal(formData.items);
    const delivery = useTypedDelivery({
        open,
        orderType,
        city: formData.city,
        items: formData.items,
        discount,
        paidElsewhere: initialData?.delivery_paid_elsewhere === true,
    });
    const { actualDeliveryFee } = delivery;
    const creditPhoneTyped = creditPhone(formData.phone);
    const creditSkipped = creditSkippedFor !== null && creditSkippedFor === creditPhoneTyped;
    const creditLeft = creditCard?.left_iqd ?? 0;
    const creditApplied = creditSkipped ? 0 : Math.min(creditLeft, Math.max(0, subtotal - discount));
    const { agreeTotal, forgetTotal } = useAgreedTotal({
        items: formData.items,
        discount,
        delivery: actualDeliveryFee,
        credit: creditApplied,
        setItems: (items) => setFormData((f) => ({ ...f, items })),
        setDiscount,
    });
    const [editingPriceIndex, setEditingPriceIndex] = useState<number | null>(null);
    const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
    const [uploadedImage, setUploadedImage] = useState<string | null>(null);
    const [isAnalyzingVoice, setIsAnalyzingVoice] = useState(false);
    const [voiceFilled, setVoiceFilled] = useState(false);
    const [isReadingMessage, setIsReadingMessage] = useState(false);
    const [messageFilled, setMessageFilled] = useState(false);
    /**
     * Voice heard that the customer already paid. That is never filled in by
     * itself (audit E-03: a misheard «مو مدفوع» made the cash to collect 0);
     * the form asks, and only the merchant's press sets "prepaid".
     */
    const [prepaidHeard, setPrepaidHeard] = useState(false);
    /** The latest voice or screenshot fill, for the fields' fill animation (fill-effect.tsx). */
    const [autoFill, setAutoFill] = useState<AutoFill>(NO_FILL);
    const [showBulkUpload, setShowBulkUpload] = useState(false);
    const [customCreatedAt, setCustomCreatedAt] = useState<string>(new Date().toISOString());
    // The picker opens on "now" so it has something to show, but only a date
    // the merchant picks is sent: the open-time default used to back-date
    // every order to when the form was opened (a minute or an hour before,
    // the day before across midnight) and log a date "edit" on its history.
    const [dateTouched, setDateTouched] = useState(false);
    const pickCreatedAt = (iso: string) => { setCustomCreatedAt(iso); setDateTouched(true); };
    const postponeTo = routeCreateOrderDate(customCreatedAt).scheduledDate;
    const [createAndNew, setCreateAndNew] = useState(false);
    const handleCreateRef = useRef<(() => void) | undefined>(undefined);
    // One key per filled-in form, sent with every press of Create: if a
    // response is lost and the merchant presses again, the server hands back
    // the order it already made instead of a second one. A new form gets a
    // new key.
    const idempotencyKeyRef = useRef(crypto.randomUUID());
    // An earlier press of Create saved this form before it was changed: that order.
    const [savedEarlier, setSavedEarlier] = useState<{ id: string; number: string } | null>(null);

    // The order being typed is kept twice. On this device as the merchant
    // types (lib/orders/create-order-draft.ts), for a page that reloads or a
    // tab that dies with the dialog open. And on the shop's account once the
    // dialog closes (lib/orders/order-drafts.ts): the X, a click outside, Esc
    // or «احفظه مسودة» save it there, where any computer and any staff member
    // who adds orders can open it again. Only a blank New order keeps one; a
    // prefilled form (a reorder, a customer's page) never does.
    const draftKey = tenantId && user?.id ? createOrderDraftKey(tenantId, user.id) : null;
    const keepsDraft = open && !initialData && draftKey !== null;
    const draftActions = useOrderDraftActions();
    const { data: savedDrafts } = useOrderDrafts(keepsDraft);
    const draftToOpen = useOrderStore((s) => s.draftToOpen);
    const createPrefill = useOrderStore((s) => s.createPrefill);
    const openSavedOrderDraft = useOrderStore((s) => s.openSavedOrderDraft);
    /** draftIdRef for rendering: the drafts list leaves out the draft this form holds. */
    const [formDraftId, setFormDraftId] = useState(() => crypto.randomUUID());
    /** This form's saved-draft id, made with the form, so every save of it updates the one draft. */
    const draftIdRef = useRef<string>(formDraftId);
    /** Whether a saved draft may exist under draftIdRef (then making or dropping the order deletes it). */
    const draftMayBeSaved = useRef(false);
    /** The form as it was put back or last saved, so closing it unchanged does not save it again as the closer's. */
    const draftAsOpened = useRef<string | null>(null);
    /** Whether the form shows a draft put back from this device (the dialog says so, with a way to drop it). */
    const [restored, setRestored] = useState(false);
    /** The saved draft the form was opened from (the dialog says who saved it, with a way to delete it). */
    const [openedDraft, setOpenedDraft] = useState<SavedOrderDraft | null>(null);
    // One report per dialog: a device that refuses storage (private mode,
    // full) would otherwise report on every key press.
    const draftFailureReported = useRef(false);
    const withDraftStorage = <T,>(operation: string, run: (storage: Storage) => T): T | null => {
        try {
            return run(window.localStorage);
        } catch (err) {
            if (!draftFailureReported.current) {
                draftFailureReported.current = true;
                reportOrderError(err, { operation: `create-order-draft-${operation}` });
            }
            return null;
        }
    };
    /** The form as it is now, as a draft. */
    const currentDraft = (): CreateOrderDraft & { draftId: string } => ({
        v: 1,
        savedAt: Date.now(),
        draftId: draftIdRef.current,
        idempotencyKey: idempotencyKeyRef.current,
        orderType,
        takeKind,
        takenBy,
        takePricing,
        form: formData,
        discount,
        ...delivery.draft,
        pickedCreatedAt: dateTouched ? customCreatedAt : null,
    });
    const hasTyped = draftHasContent({ form: formData });
    /**
     * Saves a draft to the shop's account. The device copy goes once it is
     * there; when the save fails the copy stays, and the next New order on
     * this device puts it back.
     */
    const keepSavedDraft = (draft: CreateOrderDraft & { draftId: string }, announce: boolean) => {
        const key = draftKey;
        const createdBy = openedDraft?.id === draft.draftId ? openedDraft.createdBy : user?.id ?? null;
        draftActions.save(draft).then(() => {
            if (key) withDraftStorage("clear", (storage) => clearCreateOrderDraftIf(storage, key, draft.draftId));
            if (!announce) return;
            const saved: SavedOrderDraft = { id: draft.draftId, createdBy, updatedBy: user?.id ?? null, updatedAt: new Date().toISOString(), draft };
            toast.success(t("orders.drafts.saved"), {
                action: { label: t("orders.drafts.open"), onClick: () => openSavedOrderDraft(saved) },
            });
        }, (err: unknown) => {
            reportOrderError(err, { operation: "order-draft-save", tenantId });
            toast.warning(t(isOrderDraftsFull(err) ? "orders.drafts.full" : "orders.drafts.saveFailed"), t("orders.drafts.keptOnDevice"));
        });
    };
    /** Drops this form's draft: the device copy, and the saved one when there may be one. */
    const discardDraft = () => {
        setRestored(false);
        setOpenedDraft(null);
        draftAsOpened.current = null;
        if (draftKey) withDraftStorage("clear", (storage) => clearCreateOrderDraft(storage, draftKey));
        if (!draftMayBeSaved.current) return;
        draftMayBeSaved.current = false;
        const id = draftIdRef.current;
        draftActions.remove(id).catch((err: unknown) => reportOrderError(err, { operation: "order-draft-delete", tenantId }));
    };
    const applyDraft = (draft: CreateOrderDraft) => {
        idempotencyKeyRef.current = draft.idempotencyKey;
        setSavedEarlier(null);
        if (draft.draftId) draftIdRef.current = draft.draftId;
        setFormDraftId(draftIdRef.current);
        draftMayBeSaved.current = true;
        draftAsOpened.current = draftFingerprint({ ...draft, draftId: draftIdRef.current });
        setOrderType(draft.orderType);
        setTakeKind(draft.takeKind);
        setTakenBy(draft.takenBy);
        setTakePricing(draft.takePricing);
        setFormData(draft.form);
        setDiscount(draft.discount);
        delivery.restore(draft);
        if (draft.pickedCreatedAt) {
            setCustomCreatedAt(draft.pickedCreatedAt);
            setDateTouched(true);
        }
    };
    /** Opens a saved draft in this form («كمّله» on a blank New order). */
    const resumeSavedDraft = (saved: SavedOrderDraft) => {
        applyDraft(saved.draft);
        setRestored(false);
        setOpenedDraft(saved);
    };
    /** The merchant's own newest saved draft, offered on a blank New order with nothing typed yet. */
    const lastOwnDraft = keepsDraft && !hasTyped && !restored && openedDraft === null
        ? savedDrafts?.find((d) => d.updatedBy === user?.id) ?? null
        : null;
    /** The shop's saved drafts for the «مسودات» list in the dialog, without the one this form holds. */
    const otherSavedDrafts = keepsDraft ? savedDrafts?.filter((d) => d.id !== formDraftId) ?? [] : [];

    // Check plan limits when modal opens
    useEffect(() => {
        if (open && session?.access_token) {
            setLimitWarning(null);
            setLimitBlocked(null);
            // The action resolves the tenant from the session token itself.
            checkOrderLimitsAction(session.access_token).then((result) => {
                const message = limitMessage(t, result.code, result.params);
                if (!result.allowed) {
                    setLimitBlocked(message ?? t("orders.create.errGeneric"));
                } else if (message) {
                    setLimitWarning(message);
                }
            }).catch(() => { /* non-critical */ });
        }
    }, [open, session?.access_token]);

    // Sync formData with initialData only when modal first opens
    // Reads initialData as it is when the modal opens; a parent re-render
    // with a new initialData object must not reset what the user has typed.
    const syncFromInitialData = useEffectEvent(() => {
        if (open) {
            setCustomCreatedAt(new Date().toISOString());
            setDateTouched(false);
        }
        if (open && initialData) {
            setFormData({
                customer_name: initialData.customer_name || "",
                phone: initialData.phone || "",
                secondary_phone: initialData.secondary_phone || "",
                city: initialData.city || "",
                address_details: initialData.address_details || "",
                items: initialData.items || [],
                notes: initialData.notes || "",
                internal_notes: initialData.internal_notes || "",
                delivery_slot: initialData.delivery_slot,
                is_gift: initialData.is_gift ?? false,
                payment_status: initialData.payment_status || "cod",
                source: initialData.source || "whatsapp",
                order_id: "",
            });
            // If items are pre-filled, calculate discount if any
            if (initialData.items && initialData.items.length > 0) {
                setDiscount(0); // Reset discount, user can set it manually
            }
        }
    });
    useEffect(() => {
        syncFromInitialData();
    }, [open]);

    // A saved draft opened from the list or a toast fills the form; otherwise
    // a blank New order puts back an order left on this device. After the
    // effect above, so a date the merchant had picked wins over "now".
    const restoreDraft = useEffectEvent(() => {
        if (!keepsDraft || !draftKey) return;
        const local = withDraftStorage("read", (storage) => readCreateOrderDraft(storage, draftKey, Date.now()));
        if (draftToOpen) {
            // A different order left on this device goes to the saved drafts
            // first: the opened draft is about to take its place here.
            if (local && local.draftId !== draftToOpen.id) keepSavedDraft({ ...local, draftId: local.draftId ?? crypto.randomUUID() }, false);
            resumeSavedDraft(draftToOpen);
            return;
        }
        if (createPrefill) {
            // Started for one customer (the top search): an order left on this
            // device is somebody else's, so it goes to the saved drafts.
            if (local) keepSavedDraft({ ...local, draftId: local.draftId ?? crypto.randomUUID() }, false);
            const form = { ...formData, ...createPrefill };
            setFormData(form);
            draftAsOpened.current = draftFingerprint({ ...currentDraft(), form });
            return;
        }
        if (local) {
            applyDraft(local);
            setRestored(true);
        }
    });
    useEffect(() => {
        restoreDraft();
    }, [keepsDraft, draftToOpen?.id, createPrefill]);

    // Keep the draft as the merchant types. Two commits hold an empty form
    // that is not the merchant's: the one in which the form starts keeping a
    // draft (the draft is put back in the next one), and the reset of a close
    // (closeDialog empties the form before the parent closes it, while the
    // save to the shop's drafts may still be on its way). Writing either
    // would delete the device copy, so neither is saved.
    const draftWasKept = useRef(false);
    const closing = useRef(false);
    const saveDraft = useEffectEvent(() => {
        const justStarted = keepsDraft && !draftWasKept.current;
        draftWasKept.current = keepsDraft;
        if (justStarted) closing.current = false;
        if (!keepsDraft || !draftKey || justStarted || closing.current) return;
        const draft = currentDraft();
        withDraftStorage("write", (storage) => writeCreateOrderDraft(storage, draftKey, draft));
    });
    useEffect(() => {
        saveDraft();
    }, [keepsDraft, formData, orderType, takeKind, takenBy, takePricing, discount, delivery.draft.deliveryFee, delivery.draft.includeDeliveryFee, delivery.draft.deliveryPicked, customCreatedAt, dateTouched]);

    // Handle order type change
    const handleOrderTypeChange = (type: OrderType) => {
        setOrderType(type);
        // Only a delivery order carries delivery, and it starts on the shop's rule again.
        delivery.followShop();
        forgetTotal();
        updateField("source", type === "delivery" ? "whatsapp" : "shop");
        if (type !== "shop") setDiscount(0);
    };

    const resetForm = () => {
        idempotencyKeyRef.current = crypto.randomUUID();
        setSavedEarlier(null);
        setSentBasket(null);
        setBasketOpened(false);
        draftIdRef.current = crypto.randomUUID();
        setFormDraftId(draftIdRef.current);
        draftMayBeSaved.current = false;
        draftAsOpened.current = null;
        setOpenedDraft(null);
        setStockWarning(null);
        setOrderType("delivery");
        setTakeKind("staff");
        setTakenBy("");
        setTakePricing("free");
        setFormData({
            customer_name: "",
            phone: "",
            secondary_phone: "",
            city: "",
            address_details: "",
            items: [],
            notes: "",
            internal_notes: "",
            delivery_slot: undefined,
            is_gift: false,
            payment_status: "cod",
            source: "whatsapp",
            order_id: "",
        });
        setErrors({});
        setDiscount(0);
        delivery.reset();
        forgetTotal();
        setOrderIdStatus("idle");
        setEditingPriceIndex(null);
        setCustomCreatedAt(new Date().toISOString());
        setDateTouched(false);
        setAutoFill(NO_FILL);
        setPrepaidHeard(false);
        setRestored(false);
    };

    const closeDialog = () => {
        closing.current = true;
        resetForm();
        onClose();
    };

    /** The X, a click outside, Esc: a blank New order with anything typed goes to the saved drafts, unless a basket just sent holds it. */
    const handleClose = () => {
        if (busy) return;
        if (keepsDraft && hasTyped && !sentBasket) {
            const draft = currentDraft();
            if (draftFingerprint(draft) !== draftAsOpened.current) keepSavedDraft(draft, true);
            // Only the customer it was started for, and nothing typed: no order to bring back.
            else if (draftKey && !draftMayBeSaved.current) withDraftStorage("clear", (storage) => clearCreateOrderDraftIf(storage, draftKey, draft.draftId));
        }
        closeDialog();
    };

    /** «احفظه مسودة»: save the order on purpose and close. */
    const handleSaveDraft = () => {
        if (busy || !keepsDraft || !hasTyped) return;
        keepSavedDraft(currentDraft(), true);
        closeDialog();
    };

    /**
     * Cancel: the merchant drops this order, so its drafts go too. A toast
     * can bring it back (as a new saved draft, so it never races the delete).
     */
    const handleCancel = () => {
        if (busy) return;
        const dropped = keepsDraft && hasTyped ? currentDraft() : null;
        discardDraft();
        closeDialog();
        if (dropped) {
            toast.success(t("orders.drafts.cancelled"), {
                action: { label: t("orders.drafts.bringBack"), onClick: () => keepSavedDraft({ ...dropped, draftId: crypto.randomUUID() }, true) },
            });
        }
    };

    /**
     * Empties the form for another order to take its place. What is typed here
     * goes to the saved drafts first (unless it was opened and not changed);
     * when that save fails the form stays as it is, so nothing typed is lost.
     * Resolves to whether the form is free.
     */
    const makeRoom = async (): Promise<boolean> => {
        if (busy || !keepsDraft) return false;
        if (hasTyped) {
            const draft = currentDraft();
            if (draftFingerprint(draft) !== draftAsOpened.current) {
                try {
                    await draftActions.save(draft);
                } catch (err) {
                    reportOrderError(err, { operation: "order-draft-save", tenantId });
                    toast.warning(t(isOrderDraftsFull(err) ? "orders.drafts.full" : "orders.drafts.saveFailed"), t("orders.drafts.switchKept"));
                    return false;
                }
                toast.success(t("orders.drafts.switchSaved"));
            }
        }
        resetForm();
        return true;
    };

    /** «كمّل» in the dialog's drafts list: the form switches to that draft. Resolves to whether it switched. */
    const switchToSavedDraft = async (saved: SavedOrderDraft): Promise<boolean> => {
        if (!(await makeRoom())) return false;
        resumeSavedDraft(saved);
        return true;
    };

    /**
     * A basket pressed in the «السلال» list: the form as it was sent, so it
     * can be changed and sent again under the same link, or made an order
     * here, which closes the basket. Resolves to whether it opened.
     */
    const openBasket = async (id: string, form: CreateOrderDraft): Promise<boolean> => {
        if (!(await makeRoom())) return false;
        applyDraft({ ...form, idempotencyKey: basketOrderKey(id) });
        setBasketOpened(true);
        return true;
    };

    /** "Start fresh" on a restored or opened draft: an empty form and no draft. */
    const handleStartFresh = () => {
        discardDraft();
        resetForm();
    };

    const handleOrderIdChange = (value: string) => {
        updateField("order_id", value);
    };

    useEffect(() => {
        const id = formData.order_id?.trim();
        if (!checkOrderIdExists || !id) {
            setOrderIdStatus("idle");
            return;
        }

        setOrderIdStatus("checking");
        setIsCheckingId(true);

        const timer = setTimeout(async () => {
            try {
                const exists = await checkOrderIdExists(id);
                setOrderIdStatus(exists ? "exists" : "available");
            } catch {
                // Could not verify (expired session / network) — stay silent
                // rather than claiming the id is available.
                setOrderIdStatus("idle");
            } finally {
                setIsCheckingId(false);
            }
        }, 500);

        return () => clearTimeout(timer);
    }, [formData.order_id, checkOrderIdExists]);

    const updateField = (field: string, value: string | number | boolean | undefined | string[]) => {
        // A Prime district belongs to one governorate: changing it drops the pick.
        setFormData((prev) => ({ ...prev, [field]: value, ...(field === "city" && value !== prev.city ? { prime_district: null } : {}) }));
        // The merchant chose how the customer pays: the voice question is answered.
        if (field === "payment_status") setPrepaidHeard(false);
        if (errors[field]) {
            setErrors((prev) => ({ ...prev, [field]: undefined }));
        }
    };

    /** The merchant confirms what voice heard: the customer already paid. */
    const confirmPrepaidHeard = () => updateField("payment_status", "prepaid");

    const setPrimeDistrict = (district: PrimeDistrict | null) => {
        setFormData((prev) => ({ ...prev, prime_district: district }));
    };

    // Inputs show 4-3-4 grouping; formData keeps the un-spaced value normalized on blur/submit.
    const phoneInput = useGroupedPhoneInput(formData.phone, (value) => updateField("phone", value));
    const secondaryPhoneInput = useGroupedPhoneInput(formData.secondary_phone || "", (value) => updateField("secondary_phone", value));

    const updateItem = (index: number, field: keyof OrderItem, value: string | number | boolean) => {
        setFormData((prev) => {
            const newItems = [...prev.items];
            newItems[index] = { ...newItems[index], [field]: value };
            return { ...prev, items: newItems };
        });
    };

    const removeItem = (index: number) => {
        setFormData((prev) => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== index),
        }));
    };

    /** The line that just grew instead of being added again (idea 7), for a short «زدنا الكمية». */
    const [joinedAt, setJoinedAt] = useState<number | null>(null);
    useEffect(() => {
        if (joinedAt === null) return;
        const timer = setTimeout(() => setJoinedAt(null), 2500);
        return () => clearTimeout(timer);
    }, [joinedAt]);

    const handleProductSelect = (product: PickedOrderLine) => {
        // The picker hands several lines one after another: each joins the lines as they are by then.
        setFormData((prev) => ({ ...prev, items: addOrJoinLine(prev.items, product).lines }));
        setJoinedAt(addOrJoinLine(formData.items, product).joinedAt);
    };

    /** The shop's word on one line (idea 19); an empty note takes it off. */
    const setItemNote = (index: number, note: string) => {
        setFormData((prev) => ({
            ...prev,
            items: prev.items.map((item, i) => {
                if (i !== index) return item;
                const next = { ...item };
                if (note.trim()) next.note = note;
                else delete next.note;
                return next;
            }),
        }));
    };

    // «مسح» starts the order over: what was said about the old fields (a fill's
    // phone line, a create's errors, the low-stock note, the fill light) goes too,
    // and its key: the next order typed here is not the one that was cleared.
    const handleClearFields = () => {
        discardDraft();
        idempotencyKeyRef.current = crypto.randomUUID();
        setSavedEarlier(null);
        setBasketOpened(false);
        setErrors({});
        setStockWarning(null);
        setEditingPriceIndex(null);
        setAutoFill(NO_FILL);
        setFormData({
            customer_name: "",
            phone: "",
            secondary_phone: "",
            city: "",
            address_details: "",
            items: [],
            notes: "",
            internal_notes: "",
            delivery_slot: undefined,
            is_gift: false,
            payment_status: "cod",
            source: orderType === "shop" ? "shop" : "whatsapp",
            order_id: "",
        });
        setUploadedImage(null);
        setVoiceFilled(false);
        setMessageFilled(false);
        setPrepaidHeard(false);
        setDiscount(0);
        delivery.reset();
        forgetTotal();
        setCustomCreatedAt(new Date().toISOString());
        setDateTouched(false);
    };

    const handleRemoveImage = () => {
        setUploadedImage(null);
        // Reset the file input
        const fileInput = document.getElementById('chat-image-upload') as HTMLInputElement;
        if (fileInput) {
            fileInput.value = '';
        }
    };

    /**
     * Fills the form from what a reader got. A field it did not get keeps what
     * is there; notes go after the merchant's own; products the order already
     * has are not added twice (read.withLines). A phone that is not an Iraqi
     * mobile is filled with what is wrong shown under it at once, by the rule
     * Create checks, never as if it were right; it does not replace a number
     * in the field that is a mobile (the merchant is told, sayFillPhones).
     */
    const fillFromRead = (read: OrderFill, origin: FillSource): FillOutcome => {
        // The form as it is now: a read answers seconds after it was asked.
        const held = latestForm.current;
        const delivery = orderType === "delivery" && read.delivery ? read.delivery : undefined;
        const { changed: linesChanged } = read.withLines(held.items);
        const keepPhone = keepsHeld(held.phone, read.phoneIssue);
        const keepSecondary = keepsHeld(held.secondary_phone ?? "", read.secondaryPhoneIssue);
        // The numbers the fill writes; "" leaves the field as it is.
        const phone = keepPhone ? "" : read.phone;
        const secondaryPhone = keepSecondary ? "" : read.secondary_phone;
        setFormData((prev) => ({
            ...prev,
            customer_name: read.customer_name || prev.customer_name,
            phone: phone || prev.phone,
            secondary_phone: secondaryPhone || prev.secondary_phone,
            city: read.city || prev.city,
            address_details: read.address || prev.address_details,
            notes: appendRead(prev.notes ?? "", read.notes),
            internal_notes: appendRead(prev.internal_notes ?? "", read.internal_notes),
            payment_status: read.payment || prev.payment_status,
            delivery_slot: delivery ?? prev.delivery_slot,
            source: read.source || prev.source,
            items: read.withLines(prev.items).items,
            prime_district: read.city && read.city !== prev.city ? null : prev.prime_district,
        }));
        const phoneError = phone ? readPhoneMessage(t, phone, read.phoneIssue) : null;
        const secondaryError = secondaryPhone ? readPhoneMessage(t, secondaryPhone, read.secondaryPhoneIssue) : null;
        setErrors((prev) => ({
            ...prev,
            ...(phone ? { phone: phoneError ?? undefined } : {}),
            ...(secondaryPhone ? { secondary_phone: secondaryError ?? undefined } : {}),
        }));
        const fields = filledFields({
            source: read.source,
            customer_name: read.customer_name,
            phone,
            secondary_phone: secondaryPhone,
            city: read.city,
            address_details: read.address,
            payment_status: read.payment,
            delivery_slot: delivery,
            items: linesChanged > 0 ? "changed" : "",
            notes: read.notes,
            internal_notes: read.internal_notes,
        });
        // A fill that wrote nothing has no light to play.
        if (fields.length > 0) setAutoFill((prev) => ({ run: prev.run + 1, source: origin, fields }));
        return {
            filled: fields.length > 0,
            phoneWrong: phoneError !== null,
            secondaryWrong: secondaryError !== null,
            kept: [keepPhone ? read.phone : "", keepSecondary ? read.secondary_phone : ""].filter((number) => number !== ""),
        };
    };

    /**
     * After a fill, the one thing about its phones the merchant must hear,
     * most pressing first: a main phone to fix before saving, a number read
     * that was not used, or a second number to check (it does not block
     * saving). True when there was something to say.
     */
    const sayFillPhones = ({ phoneWrong, secondaryWrong, kept }: FillPhones): boolean => {
        if (phoneWrong) toast.warning(t("orders.create.fillPhoneCheck"));
        else if (kept.length > 0) toast.warning(t("orders.create.fillPhoneKept", { phone: kept[0] }));
        else if (secondaryWrong) toast.warning(t("orders.create.fillSecondPhoneCheck"));
        else return false;
        return true;
    };

    /**
     * The chat screenshot: the server reads it with the store's own products
     * (lib/orders/screenshot-order.ts) and the form fills like «احجي الطلب»:
     * the customer, the products the chat names, payment, delivery time, the
     * app it came from and notes.
     */
    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            toast.error(t("orders.create.pickImage"));
            return;
        }

        // Show preview
        const reader = new FileReader();
        reader.onloadend = () => {
            setUploadedImage(reader.result as string);
        };
        reader.readAsDataURL(file);

        // Analyze with Gemini
        setIsAnalyzingImage(true);
        try {
            const body = new FormData();
            body.append("image", file);
            const response = await authedFetch("/api/orders/analyze-image", { method: "POST", body });
            const result: { success?: boolean; data?: unknown; error?: string } = await response.json();
            // The month's photo count moves with every read (Start reads 10).
            void queryClient.invalidateQueries({ queryKey: planAllowanceKey(tenantId, "screenshot_reads") });
            // Start's month of photo reads is used up: the upgrade moment, not an error.
            const limit = planLimitOf(result);
            if (limit) {
                handleRemoveImage();
                showUpgrade(limit.feature);
                return;
            }
            const parsed = result.success ? ScreenshotOrderSchema.safeParse(result.data) : null;
            if (!parsed?.success) {
                console.error("Failed to analyze image:", result.error);
                const refused = geminiRefusalCode(result);
                toast.error(refused
                    ? t(GEMINI_REFUSAL_MESSAGE_KEY[refused])
                    : t("orders.create.analyzeFailed", { error: result.error ? readable(result.error) : t("orders.create.unknownError") }));
                return;
            }
            const read = parsed.data;
            // The app it came from alone is no order.
            const found = read.lines.length > 0
                || [read.customer_name, read.phone, read.secondary_phone, read.city, read.address, read.notes, read.payment, read.delivery].some((value) => value !== "");
            if (!found) {
                toast.warning(t("orders.create.noDataInImage"));
                return;
            }
            const { lines, phone_issue, secondary_phone_issue, ...fields } = read;
            sayFillPhones(fillFromRead({
                ...fields,
                internal_notes: "",
                withLines: (have) => withNewLines(lines, have),
                phoneIssue: phone_issue,
                secondaryPhoneIssue: secondary_phone_issue,
            }, "image"));
        } catch (error) {
            console.error("Error uploading image:", error);
            toast.error(t("orders.create.uploadFailed"));
        } finally {
            setIsAnalyzingImage(false);
        }
    };

    /**
     * What a reader («احجي الطلب», «الصق رسالة») made of an order fills the
     * form (fillFromRead). A product already in the order gets the quantity
     * said instead of a second line (withVoiceLines). "Paid on delivery"
     * fills in; "already paid" only asks (prepaidHeard), however many times
     * the order is read. True when it filled something.
     */
    const fillFromReader = async (response: Response, catalogue: ReturnType<typeof orderCatalogue>, origin: keyof typeof READER_TEXTS): Promise<boolean> => {
        const says = READER_TEXTS[origin];
        const refused = await readGeminiRefusal(response);
        if (refused) {
            toast.error(t(GEMINI_REFUSAL_MESSAGE_KEY[refused]));
            return false;
        }
        if (response.status === 429) {
            // The store's own allowance, which is smaller for a trial store's first day.
            toast.error(t(says.limit, { n: response.headers.get("X-RateLimit-Limit") ?? String(VOICE_ORDER_DAILY_LIMIT) }));
            return false;
        }
        if (!response.ok) {
            toast.error(t(says.failed));
            return false;
        }
        const result: { data: VoiceOrder } = await response.json();
        const heard = result.data;
        if (Object.values(heard).every((value) => value.length === 0)) {
            toast.warning(t(says.nothing));
            return false;
        }
        // Only cash on delivery fills in by itself: it is the safe guess,
        // the courier still collects the order's price.
        const payment = heard.payment === "cod" ? "cod" : "";
        const asksPrepaid = heard.payment === "prepaid" && latestForm.current.payment_status !== "prepaid";
        const { items, ...fields } = heard;
        const fill = fillFromRead({
            ...fields,
            payment,
            withLines: (have) => withVoiceLines(catalogue, items, have),
            phoneIssue: phoneIssue(heard.phone),
            secondaryPhoneIssue: phoneIssue(heard.secondary_phone),
        }, origin);
        if (heard.payment === "cod") setPrepaidHeard(false);
        else if (asksPrepaid) setPrepaidHeard(true);
        if (!fill.filled) {
            // Nothing in the form changed: say so, or ask the one thing read.
            if (!sayFillPhones(fill)) toast.warning(t(asksPrepaid ? "voice.order.prepaidConfirm" : says.unchanged));
            return false;
        }
        if (!sayFillPhones(fill)) toast.success(t(says.filled));
        return true;
    };

    /** «احجي الطلب»: the recording goes to Gemini, with the shop's product names so it can pick the ones said. */
    const handleVoiceOrder = async (recording: Blob) => {
        setIsAnalyzingVoice(true);
        try {
            const catalogue = orderCatalogue(products);
            const body = new FormData();
            body.append("audio", recording, "order");
            body.append("catalogue", JSON.stringify(catalogue.map((line) => line.label)));
            const response = await authedFetch("/api/orders/analyze-voice", { method: "POST", body });
            if (await fillFromReader(response, catalogue, "voice")) setVoiceFilled(true);
        } catch (error) {
            console.error("Error reading the voice order:", error);
            toast.error(t("voice.order.failed"));
        } finally {
            setIsAnalyzingVoice(false);
        }
    };

    /** «الصق رسالة»: the customer's copied chat is read the same way. */
    const handlePastedOrder = async (text: string) => {
        const message = text.trim();
        if (!message) return;
        if (message.length > MESSAGE_ORDER_MAX_CHARS) {
            toast.warning(t("paste.order.tooLong"));
            return;
        }
        setIsReadingMessage(true);
        try {
            const catalogue = orderCatalogue(products);
            const response = await authedFetch("/api/orders/analyze-message", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message, catalogue: catalogue.map((line) => line.label) }),
            });
            if (await fillFromReader(response, catalogue, "paste")) setMessageFilled(true);
        } catch (error) {
            console.error("Error reading the pasted message:", error);
            toast.error(t("paste.order.failed"));
        } finally {
            setIsReadingMessage(false);
        }
    };

    /** One recorder for «احجي الطلب», shared by its strip and the floating copy shown while scrolling. */
    const voiceRecorder = useVoiceRecorder({
        maxSeconds: VOICE_ORDER_MAX_SECONDS,
        onDone: handleVoiceOrder,
        onFailure: (failure) => toast.error(t(failure === "blocked" ? "voice.blocked" : "voice.failed")),
    });

    /** What stops the order's products: there are none, or one was typed and not picked from the shop's list. */
    const wrongItems = (): string | undefined => {
        if (formData.items.length === 0) return t("orders.create.errNoItems");
        return formData.items.some(item => !item.product_id) ? t("orders.create.errItemNotPicked") : undefined;
    };

    const showErrors = (found: ValidationErrors) => {
        setErrors(found);

        // Scroll to the first error and put the cursor in it.
        setTimeout(() => {
            const firstErrorField = document.querySelector<HTMLElement>('.field-error, [data-error="true"]');
            if (!firstErrorField) return;
            firstErrorField.scrollIntoView({ behavior: 'smooth', block: 'center' });
            // The governorate marks the box around its button, not the button itself.
            const control = 'input, select, textarea, button';
            const target = firstErrorField.matches(control) ? firstErrorField : firstErrorField.querySelector<HTMLElement>(control);
            target?.focus({ preventScroll: true });
        }, 100);
    };

    /** Warns once when the stock does not cover the items; true when it just did. */
    const warnsOfStock = (asked: "order" | "basket"): boolean => {
        const stockItems = formData.items.filter(item => item.name.trim());
        const itemsKey = stockKeyOf(formData.items);
        if (stockWarning?.items === itemsKey) return false;
        const shortfalls = findStockShortfalls([{ status: "new", items: stockItems }], products);
        if (shortfalls.length === 0) return false;
        setStockWarning({ items: itemsKey, shortfalls, asked });
        return true;
    };

    /** Create the order; `andNew` keeps the window open on an empty form for the next one. */
    const handleCreate = async (andNew = false) => {
        setCreateAndNew(andNew);
        // Normalize phones before validation
        const normalizedPhone = normalizeIraqiPhone(formData.phone);
        const normalizedSecondary = normalizeIraqiPhone(formData.secondary_phone || '');
        // Update form with normalized values
        setFormData(prev => ({ ...prev, phone: normalizedPhone, secondary_phone: normalizedSecondary || prev.secondary_phone }));

        const newErrors: ValidationErrors = {};

        if (orderIdStatus === "exists") {
            newErrors.order_id = t("orders.create.errIdExists");
        } else if (orderIdStatus === "checking") {
            newErrors.order_id = t("orders.create.errIdChecking");
        }

        const isTake = orderType === "take";
        if (isTake) {
            if (takeKind !== "sample" && !takenBy.trim()) newErrors.taken_by = t("orders.create.errTakenBy");
        } else if (!formData.customer_name.trim()) {
            newErrors.customer_name = t("orders.create.errName");
        }
        // Phone required only for delivery orders. Same rule as OrderSchema
        // (lib/schemas.ts), so a number the form lets through is never refused
        // afterwards with the schema's English message (a 10-digit 07… used to).
        if (isTake) {
            // A take has no customer, phone or address.
        } else if (orderType === "delivery") {
            if (!normalizedPhone.trim()) {
                newErrors.phone = t("orders.create.errPhone");
            } else if (!validatePhoneDetailed(normalizedPhone).isValid) {
                newErrors.phone = t("orders.create.errPhoneInvalid");
            }
        } else if (normalizedPhone.trim() && !validatePhoneDetailed(normalizedPhone).isValid) {
            // For shop orders, validate phone only if provided
            newErrors.phone = t("orders.create.errPhoneInvalid");
        }
        const items = wrongItems();
        if (items) newErrors.items = items;

        if (orderType === "delivery") {
            if (!formData.city) {
                newErrors.city = t("orders.create.errCity");
            }
            if (!formData.address_details?.trim()) {
                newErrors.address_details = t("orders.create.errAddress");
            }
        }

        if (Object.keys(newErrors).length > 0) {
            showErrors(newErrors);
            return;
        }
        if (warnsOfStock("order")) {
            setCreateAndNew(false);
            return;
        }

        setIsCreating(true);
        setSavedEarlier(null);
        try {

            // Calculate total price from items
            const itemsTotal = formData.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
            // `price` stores the discounted line-item subtotal WITHOUT delivery —
            // the canonical convention shared with the storefront and every
            // courier export (see lib/order-money). Delivery rides along in
            // `delivery_fee`; the courier collects price + delivery_fee.
            // Sorry credit is part of the recorded discount; the server takes
            // the same amount off the number with the order.
            const wholeDiscount = discount + creditApplied;
            const finalPrice = Math.max(0, itemsTotal - wholeDiscount);

            if (isTake) {
                // Free: every line at 0, so the cost shows up as a loss and no
                // revenue is booked. Set price: the lines keep their prices.
                const takeItems = formData.items
                    .filter(item => item.name.trim())
                    .map(item => takePricing === "free" ? { ...item, price: 0 } : item);
                const takeTotal = takePricing === "free" ? 0 : takeItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
                const takeResult = await onCreate({
                    ...formData,
                    customer_name: takenBy.trim() || t("orders.create.takeSampleName"),
                    phone: "",
                    secondary_phone: undefined,
                    city: "",
                    address_details: "",
                    price: takeTotal,
                    discount_amount: 0,
                    delivery_fee: 0,
                    is_shop_order: true,
                    is_gift: false,
                    source: "shop",
                    status: "completed",
                    payment_status: takePricing === "free" ? "pending" : "paid",
                    take_kind: takeKind,
                    taken_by: takenBy.trim(),
                    internal_notes: formData.internal_notes || "",
                    items: takeItems,
                    custom_created_at: dateTouched ? customCreatedAt : undefined,
                    idempotency_key: idempotencyKeyRef.current,
                });
                if (takeResult.success) {
                    toast.success(t("orders.create.takeRecorded"));
                    discardDraft();
                    if (andNew) {
                        resetForm();
                        setCreateAndNew(false);
                    } else {
                        closeDialog();
                    }
                } else if (takeResult.savedEarlier) {
                    setSavedEarlier({ id: takeResult.savedEarlier.id, number: takeResult.savedEarlier.order_id });
                } else {
                    setErrors({ items: takeResult.error || t("orders.create.errGeneric") });
                }
                return;
            }


            const result = await onCreate({
                ...formData,
                phone: normalizedPhone,
                secondary_phone: normalizedSecondary || undefined,
                price: finalPrice,
                discount_amount: wholeDiscount,
                credit_iqd: creditApplied || undefined,
                delivery_fee: actualDeliveryFee,
                is_shop_order: orderType === "shop",
                is_gift: orderType === "delivery" && Boolean(formData.is_gift),
                prime_district: orderType === "delivery" ? primeDistrictOfOrder(formData) : null,
                status: orderType === "shop" ? "completed" : "confirmed",
                notes: orderType === "shop" ? `[طلب محل] ${formData.notes || ''}`.trim() : formData.notes,
                internal_notes: formData.internal_notes || "",
                items: formData.items.filter(item => item.name.trim()),
                custom_created_at: dateTouched ? customCreatedAt : undefined,
                idempotency_key: idempotencyKeyRef.current,
            });

            if (result.success) {
                const orderId = result.data?.order_id || '';
                const createdOrderId = result.data?.id;
                const saidAs = result.alreadySaved ? "orders.create.alreadySaved" : "orders.create.createdNumbered";
                toast.success(orderId ? t(saidAs, { id: orderId }) : t("orders.create.created"), {
                    action: createdOrderId ? {
                        label: t("orders.create.viewOrder"),
                        onClick: () => { router.push(`/orders?order=${createdOrderId}`); }
                    } : undefined,
                });

                discardDraft();
                if (andNew) {
                    resetForm();
                    setCreateAndNew(false);
                } else {
                    closeDialog();
                }
            } else if (result.savedEarlier) {
                setSavedEarlier({ id: result.savedEarlier.id, number: result.savedEarlier.order_id });
            } else {
                setErrors({ items: result.error || t("orders.create.errGeneric") });
            }
        } catch {
            setErrors({ items: t("orders.create.errUnexpected") });
        } finally {
            setIsCreating(false);
            setCreateAndNew(false);
        }
    };

    /** Leaves for an order already made. What is typed here goes to the drafts, as on any close. */
    const viewOrder = (id: string) => {
        handleClose();
        router.push(`/orders?order=${id}`);
    };

    /** The order the earlier press saved. */
    const openSavedEarlier = () => {
        if (savedEarlier) viewOrder(savedEarlier.id);
    };

    /** The form as it is now becomes an order of its own, next to the one already saved. */
    const saveAsNewOrder = () => {
        idempotencyKeyRef.current = crypto.randomUUID();
        return handleCreate();
    };

    /**
     * «دزها سلة للزبون»: this form as a basket its customer orders from a link
     * (lib/orders/basket-links.ts). The address is the customer's to write;
     * the name and the phone may wait for them too. `send` saves it and opens
     * the chat, starting inside the click; null when it was not sent, and the
     * form stays as it is.
     */
    const sendAsBasket = async (send: (id: string, form: CreateOrderDraft, credit: number) => Promise<SentBasketCard | null>) => {
        if (busy) return;
        const phone = normalizeIraqiPhone(formData.phone);
        const items = wrongItems();
        const found: ValidationErrors = {
            ...(phone.trim() && !validatePhoneDetailed(phone).isValid ? { phone: t("orders.create.errPhoneInvalid") } : {}),
            ...(items ? { items } : {}),
        };
        if (Object.keys(found).length > 0) {
            showErrors(found);
            return;
        }
        if (warnsOfStock("basket")) return;

        const id = basketIdOfKey(idempotencyKeyRef.current) ?? idempotencyKeyRef.current;
        setErrors({});
        setSendingBasket(true);
        try {
            const card = await send(id, currentDraft(), creditApplied);
            if (!card) return;
            // The basket holds this order now: its drafts go, and an order made from this form closes the basket.
            idempotencyKeyRef.current = basketOrderKey(id);
            discardDraft();
            setSentBasket(card);
        } finally {
            setSendingBasket(false);
        }
    };

    // Keep ref in sync for keyboard shortcut
    handleCreateRef.current = handleCreate;

    // Ctrl/Cmd+Enter keyboard shortcut to submit
    useEffect(() => {
        if (!open) return;
        const handler = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !busy && !sentBasket) {
                e.preventDefault();
                handleCreateRef.current?.();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [open, busy, sentBasket]);

    const total = Math.max(0, subtotal - discount - creditApplied + actualDeliveryFee);

    return {
        open,
        onClose,
        onCreate,
        checkOrderIdExists,
        initialData,
        getBlacklistEntry,
        onRetryBlacklist,
        t,
        language,
        router,
        session,
        limitWarning,
        setLimitWarning,
        limitBlocked,
        setLimitBlocked,
        orderType,
        setOrderType,
        takeKind,
        setTakeKind,
        takenBy,
        setTakenBy,
        takePricing,
        setTakePricing,
        formData,
        setFormData,
        errors,
        setErrors,
        isCreating,
        setIsCreating,
        busy,
        sendingBasket,
        sentBasket,
        sendAsBasket,
        basketOpened,
        openBasket,
        products,
        stockWarning,
        savedEarlier,
        viewOrder,
        openSavedEarlier,
        saveAsNewOrder,
        setStockWarning,
        showProductPicker,
        setShowProductPicker,
        discount,
        setDiscount,
        credit: {
            /** Waiting on the typed number. */
            left: creditLeft,
            /** Comes off this order. */
            applied: creditApplied,
            skipped: creditSkipped,
            toggle: () => setCreditSkippedFor(creditSkipped ? null : creditPhoneTyped),
        },
        orderIdStatus,
        setOrderIdStatus,
        isCheckingId,
        setIsCheckingId,
        shopFee: delivery.shopFee,
        deliveryFee: delivery.deliveryFee,
        includeDeliveryFee: delivery.includeDeliveryFee,
        shopAddsDelivery: delivery.shopAdds,
        canStopDeliveryForAll: delivery.canStopForAll,
        setShopAddsDelivery: delivery.setShopAdds,
        setDeliveryFee: (fee: number) => {
            forgetTotal();
            delivery.setDeliveryFee(fee);
        },
        setIncludeDeliveryFee: (on: boolean) => {
            forgetTotal();
            delivery.setIncludeDeliveryFee(on);
        },
        agreeTotal,
        editingPriceIndex,
        setEditingPriceIndex,
        isAnalyzingImage,
        setIsAnalyzingImage,
        uploadedImage,
        setUploadedImage,
        isAnalyzingVoice,
        voiceFilled,
        prepaidHeard,
        confirmPrepaidHeard,
        handleVoiceOrder,
        isReadingMessage,
        messageFilled,
        handlePastedOrder,
        voiceRecorder,
        autoFill,
        showBulkUpload,
        setShowBulkUpload,
        customCreatedAt,
        setCustomCreatedAt: pickCreatedAt,
        postponeTo,
        createAndNew,
        setCreateAndNew,
        handleCreateRef,
        handleOrderTypeChange,
        resetForm,
        handleClose,
        handleCancel,
        handleSaveDraft,
        canSaveDraft: keepsDraft,
        hasTyped,
        handleStartFresh,
        restored,
        openedDraft,
        lastOwnDraft,
        resumeSavedDraft,
        otherSavedDrafts,
        switchToSavedDraft,
        handleOrderIdChange,
        updateField,
        setPrimeDistrict,
        phoneInput,
        secondaryPhoneInput,
        updateItem,
        removeItem,
        handleProductSelect,
        joinedAt,
        setItemNote,
        handleClearFields,
        handleRemoveImage,
        handleImageUpload,
        handleCreate,
        subtotal,
        actualDeliveryFee,
        total,
    };
}

export type CreateOrderModel = ReturnType<typeof useCreateOrderModel>;
