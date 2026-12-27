"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { useLanguage } from "@/hooks/use-language";
import { useOrderDraftActions } from "@/hooks/use-order-drafts";
import { toast } from "@/hooks/use-toast";
import { reportOrderError } from "@/lib/order-telemetry";
import { orderDraftLines, orderDraftTotal, type SavedOrderDraft } from "@/lib/orders/order-drafts";
import { formatRelativeTime } from "@/lib/relative-time";

/** Who saved a draft: «إنت» for the merchant's own, the member's name for a colleague's. */
export function useDraftSavedBy(): (saved: SavedOrderDraft) => string {
    const { t } = useLanguage();
    const { user } = useAuth();
    const { data: members } = useTenantMembers();
    return ({ updatedBy }) => {
        if (updatedBy !== null && updatedBy === user?.id) return t("orders.drafts.you");
        return members?.find((member) => member.user_id === updatedBy)?.display_name ?? t("orders.drafts.someone");
    };
}

/** What the drafts list says of one draft, and how it is deleted: at once, with a way back in the message. */
export function useOrderDraftRow(saved: SavedOrderDraft) {
    const { t, language } = useLanguage();
    const { tenantId } = useAuth();
    const savedBy = useDraftSavedBy();
    const actions = useOrderDraftActions();
    const [deleting, setDeleting] = useState(false);
    const { form } = saved.draft;
    const lines = orderDraftLines(saved.draft);

    const remove = () => {
        setDeleting(true);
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
            setDeleting(false);
            reportOrderError(err, { operation: "order-draft-delete", tenantId });
            toast.warning(t("orders.drafts.deleteFailed"));
        });
    };

    return {
        name: form.customer_name.trim() || t("orders.drafts.noName"),
        phone: form.phone.trim(),
        items: lines.length > 0 ? lines.join("، ") : t("orders.drafts.noItems"),
        total: orderDraftTotal(saved.draft),
        savedBy: savedBy(saved),
        when: formatRelativeTime(new Date(saved.updatedAt), new Date(), language),
        deleting,
        remove,
    };
}
