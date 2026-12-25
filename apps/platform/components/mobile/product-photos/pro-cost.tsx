"use client";

import { useLanguage } from "@/hooks/use-language";
import { costOf } from "@/lib/product-photos/edit-groups";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { formatIQD } from "@/lib/utils";

interface ProCostProps {
    offer: PhotoEditOffer;
    /** How many photos are being chosen. */
    count?: number;
    /** Photos made before that still wait for a choice. */
    open?: number;
}

/** What new photos cost, in one line: how many are still free, or the fee and the most it can come to. */
export function ProCost({ offer, count = 1, open = 0 }: ProCostProps) {
    const { t } = useLanguage();
    if (offer.feeIqd === 0) return t("photos.pro.cost.none");
    const cost = costOf(count, offer, open);
    if (cost.paid === 0) return t("photos.pro.free", { count: offer.freeLeft });
    const fee = formatIQD(offer.feeIqd);
    if (count === 1) return t("photos.pro.cost.single", { fee });
    const most = formatIQD(cost.most);
    return cost.free === 0 ? t("photos.pro.cost.each", { fee, most }) : t("photos.pro.cost.mixed", { free: cost.free, fee, most });
}
