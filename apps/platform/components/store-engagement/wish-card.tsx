"use client";

import { Check, MessageCircle, Trash2, Undo2 } from "lucide-react";
import { Button } from "@scheniders/ui";
import { formatIraqiPhoneDisplay, normalizeArabic } from "@scheniders/shared";
import type { ShopperWish } from "@/hooks/use-shopper-messages";
import { useLanguage } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/baghdad-date";

/** One thing a shopper looked for here and did not find. */
export function WishCard({
    wish: w,
    asked,
    canEdit,
    busy,
    onTell,
    onDone,
    onRemove,
}: {
    wish: ShopperWish;
    /** How many open requests ask for the same thing. */
    asked: number;
    canEdit: boolean;
    busy: boolean;
    onTell: () => void;
    onDone: (done: boolean) => void;
    onRemove: () => void;
}) {
    const { t } = useLanguage();
    const done = w.handled_at !== null;
    const searchedElse = w.searched && normalizeArabic(w.searched) !== normalizeArabic(w.wanted) ? w.searched : null;
    return (
        <li className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
                <p dir="auto" className="min-w-0 text-left whitespace-pre-line text-base font-bold text-foreground">{w.wanted}</p>
                {asked > 1 && (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold tabular-nums text-amber-900">
                        {t("shopperMsgs.w.count", { count: asked })}
                    </span>
                )}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                <bdi dir="ltr">{formatBaghdadDate(w.created_at)}</bdi>
                {w.phone ? <bdi dir="ltr" className="tabular-nums">{formatIraqiPhoneDisplay(w.phone)}</bdi> : <span>{t("shopperMsgs.w.noPhone")}</span>}
                {searchedElse && <span>{t("shopperMsgs.w.searched", { text: searchedElse })}</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                {w.phone && !done && (
                    <Button variant="outline" size="sm" onClick={onTell}>
                        <MessageCircle className="me-1.5 h-4 w-4" />
                        {t("shopperMsgs.w.tell")}
                    </Button>
                )}
                {canEdit && (
                    <>
                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => onDone(!done)}>
                            {done ? <Undo2 className="me-1.5 h-4 w-4" /> : <Check className="me-1.5 h-4 w-4" />}
                            {t(done ? "shopperMsgs.w.reopen" : "shopperMsgs.w.markDone")}
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="ms-auto"
                            aria-label={t("shopperMsgs.delete")}
                            disabled={busy}
                            onClick={() => { if (window.confirm(t("shopperMsgs.deleteConfirm"))) onRemove(); }}
                        >
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </>
                )}
            </div>
        </li>
    );
}
