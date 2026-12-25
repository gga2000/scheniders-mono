"use client";

import { Check, MessageCircle, Trash2, Undo2 } from "lucide-react";
import { Button } from "@scheniders/ui";
import { formatIraqiPhoneDisplay, normalizeArabic } from "@scheniders/shared";
import type { ShopperWish } from "@/hooks/use-shopper-messages";
import { useLanguage } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/baghdad-date";
import type { WishGroup } from "@/lib/wish-groups";

/** One thing shoppers looked for here and did not find, and who asked for it. */
export function WishCard({
    wishes,
    canEdit,
    busy,
    onTell,
    onDone,
    onRemove,
}: {
    wishes: WishGroup;
    canEdit: boolean;
    busy: boolean;
    onTell: (wish: ShopperWish) => void;
    onDone: (done: boolean) => void;
    onRemove: () => void;
}) {
    const { t } = useLanguage();
    const [newest] = wishes;
    const done = newest.handled_at !== null;
    const noPhone = wishes.filter((w) => !w.phone);
    const searched = new Set(
        wishes.flatMap((w) => (w.searched && normalizeArabic(w.searched) !== normalizeArabic(w.wanted) ? [w.searched.trim()] : [])),
    );
    return (
        <li className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <p dir="auto" className="text-left whitespace-pre-line text-base font-bold text-foreground">{newest.wanted}</p>
                    {searched.size > 0 && (
                        <p className="mt-1 text-xs text-muted-foreground">{t("shopperMsgs.w.searched", { text: [...searched].join("، ") })}</p>
                    )}
                </div>
                {wishes.length > 1 && (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold tabular-nums text-amber-900">
                        {t("shopperMsgs.w.count", { count: wishes.length })}
                    </span>
                )}
                {canEdit && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="-my-1 -me-2 px-2.5"
                        aria-label={t("shopperMsgs.delete")}
                        disabled={busy}
                        onClick={() => { if (window.confirm(t("shopperMsgs.deleteConfirm"))) onRemove(); }}
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                )}
            </div>
            <ul className="mt-2 flex max-h-64 flex-col gap-2 overflow-y-auto text-sm">
                {wishes.map((w) =>
                    w.phone ? (
                        <li key={w.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            <span className="flex items-baseline gap-2">
                                <bdi dir="ltr" className="font-semibold tabular-nums text-foreground">{formatIraqiPhoneDisplay(w.phone)}</bdi>
                                <bdi dir="ltr" className="text-xs text-muted-foreground">{formatBaghdadDate(w.created_at)}</bdi>
                            </span>
                            {!done && (
                                <Button variant="outline" size="sm" className="border border-border" disabled={busy} onClick={() => onTell(w)}>
                                    <MessageCircle className="h-4 w-4" />
                                    {t("shopperMsgs.w.tell")}
                                </Button>
                            )}
                        </li>
                    ) : null,
                )}
                {noPhone.length > 0 && (
                    <li className="flex items-baseline gap-2 text-muted-foreground">
                        {noPhone.length === 1 ? t("shopperMsgs.w.noPhone") : t("shopperMsgs.w.noPhones", { count: noPhone.length })}
                        <bdi dir="ltr" className="text-xs">{formatBaghdadDate(noPhone[0].created_at)}</bdi>
                    </li>
                )}
            </ul>
            {canEdit && (
                <Button variant="ghost" size="sm" className="-ms-4 mt-1" disabled={busy} onClick={() => onDone(!done)}>
                    {done ? <Undo2 className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                    {t(done ? "shopperMsgs.w.reopen" : "shopperMsgs.w.markDone")}
                </Button>
            )}
        </li>
    );
}
