"use client";

import { FilePen, Loader2, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { useOrderDraftRow } from "@/components/orders/create-order/use-order-draft-row";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { useLanguage } from "@/hooks/use-language";
import { useOrderDrafts } from "@/hooks/use-order-drafts";
import type { SavedOrderDraft } from "@/lib/orders/order-drafts";
import { formatIQD } from "@/lib/utils";

interface NewOrderDraftsSheetProps {
    m: CreateOrderModel;
    open: boolean;
    onClose: () => void;
}

/** The shop's saved drafts, newest first: a tap carries one on (what was typed goes to the drafts first), the bin deletes it, with a way back. */
export function NewOrderDraftsSheet({ m, open, onClose }: NewOrderDraftsSheetProps) {
    const { t } = m;
    return (
        <PhoneSheet open={open} onClose={onClose} title={t("orders.drafts.title")} bodyClassName="px-2.5" data-testid="phone-order-drafts-sheet">
            <Drafts m={m} onClose={onClose} />
        </PhoneSheet>
    );
}

function Drafts({ m, onClose }: { m: CreateOrderModel; onClose: () => void }) {
    const { t, canSaveDraft, otherSavedDrafts, switchToSavedDraft } = m;
    const { isError, refetch } = useOrderDrafts(canSaveDraft);
    const [switching, setSwitching] = useState<string | null>(null);
    // A colleague may have saved or carried on one since the form opened.
    useEffect(() => { void refetch(); }, [refetch]);

    const pick = (saved: SavedOrderDraft) => {
        setSwitching(saved.id);
        void switchToSavedDraft(saved).then((switched) => {
            setSwitching(null);
            if (switched) onClose();
        });
    };

    if (isError) return <PhoneEmpty name="drafts-failed" icon={TriangleAlert} title={t("orders.drafts.loadFailed")} action={{ label: t("phone.home.retry"), onClick: () => void refetch() }} alert />;
    if (otherSavedDrafts.length === 0) return <PhoneEmpty name="drafts-none" icon={FilePen} title={t("orders.drafts.empty")} />;
    return (
        <>
            <p className="px-2.5 pb-2 text-[15px] text-[var(--foreground-muted)]">{t("orders.drafts.hint")}</p>
            <ul className="space-y-1">
                {otherSavedDrafts.map((saved) => <DraftRow key={saved.id} saved={saved} switching={switching} onPick={() => pick(saved)} />)}
            </ul>
        </>
    );
}

function DraftRow({ saved, switching, onPick }: { saved: SavedOrderDraft; switching: string | null; onPick: () => void }) {
    const { t } = useLanguage();
    const { name, phone, items, total, savedBy, when, deleting, remove } = useOrderDraftRow(saved);
    const busy = deleting || switching !== null;
    return (
        <li className="flex items-center gap-1 rounded-[22px] active:bg-foreground/[0.04]">
            <button type="button" onClick={onPick} disabled={busy} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 ps-2.5 text-start disabled:opacity-60">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-foreground/[0.06] [&_svg]:h-5 [&_svg]:w-5">{switching === saved.id ? <Loader2 className="animate-spin" /> : <FilePen />}</span>
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                        <bdi className="min-w-0 truncate text-[17px] font-bold text-foreground">{name}</bdi>
                        <bdi className="shrink-0 text-[16px] font-extrabold tabular-nums text-foreground">{formatIQD(total)}</bdi>
                    </span>
                    <span className="block truncate text-[14px] text-[var(--foreground-muted)]">{items}</span>
                    <span className="block truncate text-[14px] text-[var(--foreground-muted)]">{[phone, savedBy, when].filter(Boolean).map((part, index) => <span key={part}>{index > 0 && " · "}<bdi>{part}</bdi></span>)}</span>
                </span>
            </button>
            <button type="button" onClick={remove} disabled={busy} aria-label={`${t("orders.drafts.delete")}: ${name}`} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-red-700 active:bg-red-500/10 disabled:opacity-40 dark:text-red-300">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
            </button>
        </li>
    );
}
