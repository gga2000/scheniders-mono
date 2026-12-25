"use client";

import { useState } from "react";
import { FilePen, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useAuth } from "@/components/auth/auth-provider";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { useOrderDraftActions, useOrderDrafts } from "@/hooks/use-order-drafts";
import { toast } from "@/hooks/use-toast";
import { reportOrderError } from "@/lib/order-telemetry";
import { formatRelativeTime } from "@/lib/relative-time";
import { formatIQD } from "@/lib/utils";
import { orderDraftLines, orderDraftTotal, type SavedOrderDraft } from "@/lib/orders/order-drafts";
import type { CreateOrderModel } from "./use-create-order-model";

/**
 * «مسودات» in the New order header: the shop's saved New orders, newest
 * first, without the one the form holds. «كمّل» switches the form to one
 * (what was typed goes to the drafts first); the bin deletes it, with a way
 * back. Shown only on a blank New order while the shop has another draft.
 */
export function CreateOrderDraftsMenu({ m }: { m: CreateOrderModel }) {
    const { t, canSaveDraft, otherSavedDrafts } = m;
    const [open, setOpen] = useState(false);
    const [switching, setSwitching] = useState(false);
    const { isError, refetch } = useOrderDrafts(canSaveDraft);
    const count = otherSavedDrafts.length;
    if (!canSaveDraft || (count === 0 && !open)) return null;

    const pick = (saved: SavedOrderDraft) => {
        setSwitching(true);
        void m.switchToSavedDraft(saved).then((switched) => {
            setSwitching(false);
            if (switched) setOpen(false);
        });
    };

    return (
        <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) void refetch(); }}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-drafts-menu=""
                    title={t("orders.drafts.buttonTip")}
                    aria-label={`${t("orders.drafts.button")} ${count}`}
                    className="px-2 py-1 flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-all"
                >
                    <FilePen className="h-3 w-3" />
                    {t("orders.drafts.button")}
                    <span className="min-w-4 h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">{count}</span>
                </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} collisionPadding={16} className="w-[440px] max-w-[90vw] p-2 rounded-2xl border-(--card-border) bg-white shadow-xl dark:bg-gray-900">
                <div className="flex items-baseline justify-between gap-3 px-2 pt-1 pb-2.5 border-b border-[var(--card-border)]">
                    <span className="text-sm font-bold text-foreground">{t("orders.drafts.title")}</span>
                    <span className="text-[11px] text-muted-foreground"><bdi>{t("orders.drafts.hint")}</bdi></span>
                </div>
                {isError ? (
                    <p className="px-2 py-4 text-xs text-red-600"><bdi>{t("orders.drafts.loadFailed")}</bdi></p>
                ) : count === 0 ? (
                    <p className="px-2 py-4 text-xs text-muted-foreground"><bdi>{t("orders.drafts.empty")}</bdi></p>
                ) : (
                    <ul className="max-h-[60vh] overflow-y-auto">
                        {otherSavedDrafts.map((saved) => (
                            <OrderDraftRow key={saved.id} m={m} saved={saved} switching={switching} onPick={() => pick(saved)} />
                        ))}
                    </ul>
                )}
            </PopoverContent>
        </Popover>
    );
}

function OrderDraftRow({ m, saved, switching, onPick }: { m: CreateOrderModel; saved: SavedOrderDraft; switching: boolean; onPick: () => void }) {
    const { t, language } = m;
    const { user, tenantId } = useAuth();
    const { data: members } = useTenantMembers();
    const actions = useOrderDraftActions();
    const [busy, setBusy] = useState(false);
    const form = saved.draft.form;
    const name = form.customer_name.trim() || t("orders.drafts.noName");
    const lines = orderDraftLines(saved.draft);
    const savedBy = saved.updatedBy !== null && saved.updatedBy === user?.id
        ? t("orders.drafts.you")
        : members?.find((member) => member.user_id === saved.updatedBy)?.display_name ?? t("orders.drafts.someone");

    const remove = () => {
        setBusy(true);
        actions.remove(saved.id).then(() => {
            toast.success(t("orders.drafts.deleted"), {
                action: {
                    label: t("orders.drafts.undo"),
                    onClick: () => {
                        actions.save({ ...saved.draft, draftId: saved.id }).catch((err: unknown) => {
                            reportOrderError(err, { operation: "order-draft-undo-delete", tenantId });
                            toast.warning(t("orders.drafts.saveFailed"), t("team.invite.tryAgain"));
                        });
                    },
                },
            });
        }, (err: unknown) => {
            setBusy(false);
            reportOrderError(err, { operation: "order-draft-delete", tenantId });
            toast.warning(t("orders.drafts.deleteFailed"));
        });
    };

    return (
        <li className="flex items-center gap-2.5 px-2 py-2.5 border-b border-[var(--card-border)] last:border-b-0">
            <button
                type="button"
                onClick={remove}
                disabled={busy || switching}
                title={t("orders.drafts.delete")}
                aria-label={t("orders.drafts.delete")}
                className="shrink-0 w-8 h-8 rounded-lg border border-red-200 bg-red-50/60 text-red-600 hover:bg-red-100 flex items-center justify-center transition-colors disabled:opacity-50 dark:border-red-500/30 dark:bg-red-500/10"
            >
                <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
                type="button"
                onClick={onPick}
                disabled={busy || switching}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-[var(--button-success)] hover:bg-[var(--button-success-hover)] text-white text-xs font-bold transition-colors disabled:opacity-60"
            >
                {t("orders.drafts.continue")}
            </button>
            <span className="shrink-0 text-sm font-extrabold tabular-nums text-foreground">{formatIQD(orderDraftTotal(saved.draft))}</span>
            <div className="min-w-0 flex-1 text-right">
                <p className="text-sm font-bold text-foreground truncate">
                    <bdi>{[name, form.phone.trim()].filter(Boolean).join(" · ")}</bdi>
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground truncate">
                    <bdi>{lines.length > 0 ? lines.join("، ") : t("orders.drafts.noItems")}</bdi>
                    {" · "}
                    <bdi>{savedBy}</bdi>
                    {" · "}
                    <bdi>{formatRelativeTime(new Date(saved.updatedAt), new Date(), language)}</bdi>
                </p>
            </div>
        </li>
    );
}
