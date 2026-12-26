"use client";

import { formatRelativeTime } from "@/lib/relative-time";
import type { CreateOrderModel } from "./use-create-order-model";
import { useDraftSavedBy } from "./use-order-draft-row";

export interface DraftNoteWords {
    /** "basket": a basket sent to a customer, opened again. "device": put back from this device. "saved": a draft from the shop's list. */
    from: "basket" | "device" | "saved";
    label: string;
    /** Whose draft, or for whom, and when it was saved; a basket and a form put back from this device have none. */
    who: string | null;
    when: string | null;
    action: string;
    onAction: () => void;
}

/**
 * Where a blank New order's fields came from: a basket opened again, an order put back from this
 * device, a saved draft being continued, or (nothing typed yet) the merchant's
 * own last draft, one press away. Null when it is simply empty.
 */
export function useDraftNote(m: CreateOrderModel): DraftNoteWords | null {
    const { t, language, basketOpened, restored, openedDraft, lastOwnDraft, handleStartFresh, resumeSavedDraft } = m;
    const savedBy = useDraftSavedBy();
    const ago = (at: string) => formatRelativeTime(new Date(at), new Date(), language);

    if (basketOpened) {
        return { from: "basket", label: t("orders.baskets.editing"), who: null, when: null, action: t("orders.baskets.editingNew"), onAction: handleStartFresh };
    }
    if (restored) {
        return { from: "device", label: t("orders.create.draftRestored"), who: null, when: null, action: t("orders.create.startFresh"), onAction: handleStartFresh };
    }
    if (openedDraft) {
        return { from: "saved", label: t("orders.drafts.continuing"), who: savedBy(openedDraft), when: ago(openedDraft.updatedAt), action: t("orders.drafts.delete"), onAction: handleStartFresh };
    }
    if (lastOwnDraft) {
        const { customer_name, phone } = lastOwnDraft.draft.form;
        const who = [customer_name.trim() || t("orders.drafts.noName"), phone.trim()].filter(Boolean).join(" · ");
        return { from: "saved", label: t("orders.drafts.last"), who, when: ago(lastOwnDraft.updatedAt), action: t("orders.drafts.resume"), onAction: () => resumeSavedDraft(lastOwnDraft) };
    }
    return null;
}
