"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useWholesaleDrafts, type SavedDraft } from "@/hooks/use-wholesale-drafts";
import { piecesText } from "@/lib/wholesale/words";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { FILL_BUTTON, MAIN_BUTTON, NOTE } from "../look";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";

/** Lists begun and not saved: they wait here until they are finished or dropped. */
export function UnfinishedLists() {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const { drafts, keepDraft, dropDraft } = useWholesaleDrafts();
    const waiting = Object.entries(drafts);
    if (!waiting.length) return null;
    const drop = (shopId: string, saved: SavedDraft) => {
        dropDraft(shopId);
        toast.success(t("wholesale.draft.dropped"), { action: { label: t("wholesale.undo"), onClick: () => keepDraft(shopId, saved) } });
    };
    return (
        <ul className="grid gap-2.5">
            {waiting.map(([shopId, saved]) => (
                <li key={shopId} className={cn(NOTE, "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-4 py-3")}>
                    <Pencil className="size-5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1 basis-40">
                        <p className="text-sm font-semibold">{t("wholesale.draft.waits")}</p>
                        <ShopName name={saved.shopName} />
                    </div>
                    <span className="text-sm font-semibold">{piecesText(t, saved.pieces)}</span>
                    <Amount value={saved.total} className="text-lg font-bold" />
                    <button type="button" onClick={() => open({ kind: "list", shopId })} className={MAIN_BUTTON}>{t("wholesale.draft.resume")}</button>
                    <button type="button" aria-label={t("wholesale.draft.drop", { name: saved.shopName })} onClick={() => drop(shopId, saved)} className={cn(FILL_BUTTON, "w-11 px-0 text-inherit")}><Trash2 className="size-[18px]" aria-hidden="true" /></button>
                </li>
            ))}
        </ul>
    );
}
