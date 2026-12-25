"use client";

import { X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoQueue, ProWish, WaitingPhoto } from "@/lib/product-photos/queue";

/** Photos marked for a professional one that none was made of: why, told once. They are safe on their products as they are. */
export function ProStayed({ queue, waiting }: { queue: PhotoQueue; waiting: readonly WaitingPhoto[] }) {
    const { t } = useLanguage();
    const why = new Map<NonNullable<ProWish["refused"]>, string[]>();
    for (const { id, pro } of waiting) {
        if (pro?.refused) why.set(pro.refused, [...(why.get(pro.refused) ?? []), id]);
    }
    return [...why].map(([reason, ids]) => (
        <div key={reason} role="status" data-testid="pro-stayed" className="flex items-start gap-2 rounded-2xl bg-[var(--card-bg)] py-1.5 pe-1.5 ps-4 text-sm leading-relaxed text-foreground">
            <p className="min-w-0 flex-1 py-1.5">
                <b className="block">{t("photos.pro.stayed", { count: ids.length })}</b>
                {t(`photos.pro.refused.${reason}`)}
            </p>
            <button type="button" onClick={() => ids.forEach((id) => void queue.drop(id))} aria-label={t("photos.pro.close")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-foreground/5">
                <X className="h-5 w-5" aria-hidden />
            </button>
        </div>
    ));
}
