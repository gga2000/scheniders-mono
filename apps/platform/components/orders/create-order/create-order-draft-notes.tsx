"use client";

import { FileClock, History, Link2 } from "lucide-react";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { formatRelativeTime } from "@/lib/relative-time";
import type { SavedOrderDraft } from "@/lib/orders/order-drafts";
import { DraftNote } from "../draft-note";
import type { CreateOrderModel } from "./use-create-order-model";

/**
 * The line at the top of a blank New order that says where the form came
 * from: a basket opened again, an order put back from this device, a saved
 * draft being continued, or (nothing typed yet) the merchant's own last
 * draft, one click away.
 */
export function CreateOrderDraftNotes({ m }: { m: CreateOrderModel }) {
    const { t, basketOpened, restored, openedDraft, lastOwnDraft, handleStartFresh, resumeSavedDraft } = m;
    if (basketOpened) {
        return (
            <DraftNote
                icon={<Link2 className="w-4 h-4 text-blue-600 shrink-0" />}
                text={t("orders.baskets.editing")}
                action={t("orders.baskets.editingNew")}
                onAction={handleStartFresh}
            />
        );
    }
    if (restored) {
        return (
            <DraftNote
                icon={<History className="w-4 h-4 text-blue-600 shrink-0" />}
                text={t("orders.create.draftRestored")}
                action={t("orders.create.startFresh")}
                onAction={handleStartFresh}
            />
        );
    }
    if (openedDraft) {
        return (
            <DraftNote
                icon={<FileClock className="w-4 h-4 text-blue-600 shrink-0" />}
                text={<SavedDraftLine m={m} label={t("orders.drafts.continuing")} saved={openedDraft} />}
                action={t("orders.drafts.delete")}
                onAction={handleStartFresh}
            />
        );
    }
    if (lastOwnDraft) {
        return (
            <DraftNote
                icon={<FileClock className="w-4 h-4 text-blue-600 shrink-0" />}
                text={<SavedDraftLine m={m} label={t("orders.drafts.last")} saved={lastOwnDraft} customer />}
                action={t("orders.drafts.resume")}
                onAction={() => resumeSavedDraft(lastOwnDraft)}
            />
        );
    }
    return null;
}

/** «آخر طلب ما كملته: محمد · 0770… · قبل دقيقة» or «تكمل مسودة · نور · قبل 5 دقايق». */
function SavedDraftLine({ m, label, saved, customer = false }: { m: CreateOrderModel; label: string; saved: SavedOrderDraft; customer?: boolean }) {
    const { t, language } = m;
    const savedBy = useSavedByName(saved.updatedBy, m);
    const when = formatRelativeTime(new Date(saved.updatedAt), new Date(), language);
    const form = saved.draft.form;
    const who = customer
        ? [form.customer_name.trim() || t("orders.drafts.noName"), form.phone.trim()].filter(Boolean)
        : [savedBy];
    return <>{label} <b>{who.join(" · ")}</b> · {when}</>;
}

/** «إنت» for the merchant's own draft, the member's name for a colleague's. */
function useSavedByName(userId: string | null, m: CreateOrderModel): string {
    const { data: members } = useTenantMembers();
    if (userId !== null && userId === m.userId) return m.t("orders.drafts.you");
    return members?.find((member) => member.user_id === userId)?.display_name ?? m.t("orders.drafts.someone");
}
