"use client";

import { useLanguage } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { SET_LOOKS } from "@/lib/product-photos/looks";
import { priceOf } from "@/lib/product-photos/photo-sets";
import { formatIQD } from "@/lib/utils";
import type { ToMake } from "./make-looks";

interface MakeCostProps {
    offer: PhotoEditOffer;
    what: ToMake;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
}

/** What it takes, in one line under the button, and where the photo goes. */
export function MakeCost({ offer, what, open }: MakeCostProps) {
    const { t } = useLanguage();
    const freeLeft = Math.max(0, offer.freeLeft - open);
    const photos = what === "set" ? SET_LOOKS.map((look) => ({ look, inSet: true })) : [{ look: what, inSet: false }];
    const price = priceOf(photos, { ...offer, freeLeft });
    const takes = price.free + price.pack;

    const cost = () => {
        if (offer.feeIqd === 0 && offer.lookFeeIqd === 0) return t("photos.pro.cost.none");
        const most = formatIQD(price.iqd);
        if (what !== "set") return price.iqd > 0 ? t("photos.pro.cost.single", { fee: most }) : t(price.free > 0 ? "photos.studio.fromFree" : "photos.studio.fromPack");
        if (price.iqd === 0) return t(price.pack > 0 ? "photos.set.costPack" : "photos.set.costFree", { count: takes, left: freeLeft + offer.packLeft });
        return takes > 0 ? t("photos.set.costRest", { count: takes, most }) : t("photos.set.cost", { most });
    };
    return (
        <p aria-live="polite" className="text-center text-sm leading-relaxed text-[var(--foreground-muted)]">
            {cost()} {what !== "set" && t(what === "clean" ? "photos.studio.takesPlace" : "photos.studio.goesBeside")}
        </p>
    );
}
