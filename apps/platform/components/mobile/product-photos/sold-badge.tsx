"use client";

import { useLanguage } from "@/hooks/use-language";
import { perHundred, sidesOf, verdictOf, type PhotoResult } from "@/lib/product-photos/results";
import { cn } from "@/lib/utils";

/** What a new photo did for its product, on the photo itself. Opens the whole answer. */
export function SoldBadge({ result, name, onOpen }: { result: PhotoResult; name: string; onOpen: () => void }) {
    const { t } = useLanguage();
    const { kind } = verdictOf(result);
    const sides = sidesOf(result);
    const said = kind === "more" ? t("photos.sold.badge.more", { old: perHundred(sides.old), new: perHundred(sides.new) }) : kind === "less" ? t("photos.sold.badge.less") : kind === "same" ? t("photos.sold.badge.same") : kind === "testing" ? t("photos.sold.badge.testing") : t("photos.sold.badge.counting");
    return (
        <button type="button" data-testid="sold-badge" data-kind={kind} aria-label={`${t("photos.sold.title")} ${name}: ${said}`} onClick={onOpen} className="absolute bottom-0 start-0 flex h-12 items-end p-2">
            <b className={cn("flex h-8 items-center rounded-full px-3 text-[13.5px] tabular-nums", kind === "more" ? "bg-[#ffd29a] text-[#1d1715]" : kind === "less" ? "bg-[#1d1715] text-white" : "bg-white text-[#1d1715]")}>{said}</b>
        </button>
    );
}
