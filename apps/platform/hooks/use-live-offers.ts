"use client";

import { useMemo } from "react";
import { NO_LIVE_OFFERS, offerRuleFromRow, type LiveOffers } from "@scheniders/shared";
import { useBuilderOffers, useProductGroups } from "@/hooks/use-offer-builder";
import { useOfferSettings } from "@/hooks/use-offers";
import { usePlanFeatureKnown } from "@/hooks/use-plan-feature";
import type { BuilderOfferRow } from "@/lib/offers/builder-model";

const isForEveryBuyer = (row: BuilderOfferRow) => row.is_active && row.access === "auto" && row.max_orders === null && !row.once_per_phone;

/**
 * The offers the store gives every buyer right now, as its own read builds
 * them (apps/storefront/lib/store-offers.ts): the plan must sell offers and
 * the shop must not have paused them. One that needs a code, ends after so
 * many orders or counts once for each number is left out: a list sent around
 * must not promise its price to everybody. `live` is undefined until all that
 * is known, so no screen shows a price the store doesn't charge. A screen that
 * needs them only sometimes passes `enabled`, and nothing is read until then.
 */
export function useLiveOffers({ enabled: wanted = true }: { enabled?: boolean } = {}): { live: LiveOffers | undefined; isError: boolean } {
    const allowed = usePlanFeatureKnown("offers");
    const settings = useOfferSettings({ enabled: wanted });
    const paused = settings.data?.offers_paused;
    const enabled = wanted && allowed === true && paused === false;
    const offers = useBuilderOffers({ enabled });
    const groups = useProductGroups({ enabled });

    const live = useMemo(() => {
        if (allowed === false || paused) return NO_LIVE_OFFERS;
        if (!enabled || !offers.data || !groups.data) return undefined;
        return {
            rules: offers.data.filter(isForEveryBuyer).flatMap((row) => offerRuleFromRow(row) ?? []),
            groups: groups.data.map((group) => ({ id: group.id, productIds: group.product_ids ?? [] })),
        };
    }, [allowed, paused, enabled, offers.data, groups.data]);
    return { live, isError: live === undefined && (settings.isError || offers.isError || groups.isError) };
}
