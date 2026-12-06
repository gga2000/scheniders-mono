"use client";

import { FileClock, History } from "lucide-react";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { formatRelativeTime } from "@/lib/relative-time";
import type { SavedOrderDraft } from "@/lib/orders/order-drafts";
import type { CreateOrderModel } from "./use-create-order-model";

/**
 * The line at the top of a blank New order that says where the form came
 * from: an order put back from this device, a saved draft being continued,
 * or (nothing typed yet) the merchant's own last draft, one click away.
 */
export function CreateOrderDraftNotes({ m }: { m: CreateOrderModel }) {
    const { t, restored, openedDraft, lastOwnDraft, handleStartFresh, resumeSavedDraft } = m;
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

function DraftNote({ icon, text, action, onAction }: { icon: React.ReactNode; text: React.ReactNode; action: string; onAction: () => void }) {
    return (
        <div role="status" className="flex items-center justify-between gap-3 p-3 rounded-xl bg-blue-50 border border-blue-200">
            <div className="flex items-center gap-2.5 min-w-0">
                {icon}
                <p className="text-xs text-blue-800 truncate">
                    <bdi>{text}</bdi>
                </p>
            </div>
            <button
                type="button"
                onClick={onAction}
                className="shrink-0 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-100 transition-colors"
            >
                {action}
            </button>
        </div>
    );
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
