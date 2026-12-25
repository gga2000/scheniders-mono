"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import Image from "next/image";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoSet } from "@/lib/product-photos/photo-sets";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { lookPicture } from "./look-picture";

const EXAMPLES = ["clean", "stone", "oud", "close"] as const;
const LINE = "flex w-full items-center gap-2.5 rounded-2xl bg-[var(--card-bg)] px-4 py-3 text-start text-sm font-medium leading-relaxed text-foreground";

interface SetCardProps {
    sets: readonly PhotoSet[];
    /** Opens the photos of a product, or the choice of one. */
    onOpen: (productId?: string) => void;
}

/** Photo sets on the photo page: one to look at, one on its way, and always the offer to make another. */
export function SetCard({ sets, onOpen }: SetCardProps) {
    const { t } = useLanguage();
    const ready = sets.find((set) => set.ready > 0);
    const making = sets.find((set) => set.working > 0 && set !== ready);
    const failed = sets.find((set) => set.ready + set.working === 0);

    return (
        <div data-testid="set-card" className="space-y-3">
            {ready && (
                <button type="button" onClick={() => onOpen(ready.productId)} className="block w-full space-y-4 rounded-[28px] bg-[#ffd29a] p-5 text-start text-[#1d1715]">
                    <span className="block space-y-1">
                        <b className={cn(DISPLAY, "block text-2xl leading-tight")}>{t("photos.set.ready")}</b>
                        <span className="block text-base font-medium">{t("photos.set.readyIntro")}</span>
                    </span>
                    <span className="grid grid-cols-4 gap-2">
                        {ready.photos.flatMap(({ id, url }) => (url ? [<ThumbImg key={id} src={url} size={80} alt="" className="aspect-square w-full rounded-2xl object-cover" />] : [])).slice(0, 4)}
                    </span>
                </button>
            )}
            {making && (
                <button type="button" onClick={() => onOpen(making.productId)} className={LINE}>
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden />
                    {t("photos.set.working", { count: making.working })}
                </button>
            )}
            {!ready && !making && failed && (
                <button type="button" onClick={() => onOpen(failed.productId)} className={LINE}>
                    <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">{t("photos.pro.failed", { count: failed.photos.length })}</span>
                    <b>{t("photos.pro.see")}</b>
                </button>
            )}
            <button type="button" onClick={() => onOpen()} className="block w-full space-y-4 rounded-[28px] bg-[var(--card-bg)] p-5 text-start">
                <span className="block space-y-1">
                    <b className={cn(DISPLAY, "block text-2xl leading-tight text-foreground")}>{t("photos.set.title")}</b>
                    <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.set.intro")}</span>
                </span>
                {!ready && (
                    <span className="grid grid-cols-4 gap-2">
                        {EXAMPLES.map((look) => (
                            <Image key={look} src={lookPicture(look)} alt="" width={88} height={88} unoptimized className="aspect-square w-full rounded-2xl object-cover" />
                        ))}
                    </span>
                )}
            </button>
        </div>
    );
}
