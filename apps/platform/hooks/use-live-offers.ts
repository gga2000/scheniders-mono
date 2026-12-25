"use client";

import { useMemo } from "react";
import { NO_LIVE_OFFERS, offerRuleFromRow, type LiveOffers } from "@scheniders/shared";
import { useBuilderOffers, useProductGroups } from "@/hooks/use-offer-builder";
import { useOfferSettings } from "@/hooks/use-offers";
import { usePlanFeatureKnown } from "@/hooks/use-plan-feature";

/**
 * The offers the store prices by right now, as the store's own read builds
 * them (apps/storefront/lib/store-offers.ts): the plan must sell offers and
 * the shop must not have paused them. `live` is undefined until that is
 * known, so no screen shows a price the store doesn't charge.
 */
export function useLiveOffers(): { live: LiveOffers | undefined; isError: boolean } {
    const allowed = usePlanFeatureKnown("offers");
    const settings = useOfferSettings();
    const paused = settings.data?.offers_paused;
    const enabled = allowed === true && paused === false;
    const offers = useBuilderOffers({ enabled });
    const groups = useProductGroups({ enabled });

    const live = useMemo(() => {
        if (allowed === false || paused) return NO_LIVE_OFFERS;
        if (!enabled || !offers.data || !groups.data) return undefined;
        return {
            rules: offers.data.filter((row) => row.is_active).flatMap((row) => offerRuleFromRow(row) ?? []),
            groups: groups.data.map((group) => ({ id: group.id, productIds: group.product_ids ?? [] })),
        };
    }, [allowed, paused, enabled, offers.data, groups.data]);
    return { live, isError: live === undefined && (settings.isError || offers.isError || groups.isError) };
}
