"use client";

import { useCallback, useMemo } from "react";
import { useAdLinks, useLinkAds, useProductAdLimits, type AdLinkChange } from "@/hooks/use-ad-products";
import { useLanguage } from "@/hooks/use-language";
import type { MetaAdsReport } from "@/hooks/use-meta-ads";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { toast } from "@/hooks/use-toast";
import type { AdsetTotals } from "@/lib/ads-creatives";
import { adLimit, guessAdProducts, readAd, sellsOf, type AdGuess, type AdLimit, type AdReading, type AdLinks, type Sells } from "@/lib/ads-products";
import type { OfferProduct } from "@/lib/offers/offers-view";
import { adsOf, type AdsRow } from "../page/ads-rows";

/** What one row of the table says about its product. */
export interface RowProduct {
    sells: Sells;
    /** The product it sells, or the one Fermi guesses. */
    product: OfferProduct | null;
    guessed: boolean;
    /** Null until the merchant has said what it sells. */
    limit: AdLimit | null;
    reading: AdReading | null;
}

export interface AdsAndProducts {
    products: readonly OfferProduct[];
    of: (row: AdsRow) => RowProduct;
    /** Fermi's guesses for the ads nobody named, ready to save in one press. */
    guesses: readonly AdGuess[];
    /** Null for those who only look. */
    link: ((changes: readonly AdLinkChange[]) => void) | null;
    linking: boolean;
}

const NO_LINKS: AdLinks = new Map();

/**
 * Ties the ads on screen to the shop's products: what each sells, Fermi's
 * guess for the rest, and whether it pays. Null while it loads, and when the
 * links, the products or the ads could not be read: the table then stands as
 * it was.
 */
export function useAdsAndProducts(report: MetaAdsReport | undefined, adsets: readonly AdsetTotals[] | null, canLink: boolean): AdsAndProducts | null {
    const { t } = useLanguage();
    const links = useAdLinks();
    const { products, pending, error: productsError } = useProductsCrud();
    const noProducts = pending || (productsError !== null && products.length === 0);
    const { mutate, isPending: linking } = useLinkAds();
    const named = links.data ?? NO_LINKS;
    const sold = useMemo(() => [...new Set([...named.values()].filter((id): id is string => id !== null))], [named]);
    const limits = useProductAdLimits(sold, named.size > 0);

    const link = useCallback(
        (changes: readonly AdLinkChange[]) => mutate(changes, { onError: () => toast({ title: t("adsPage.product.saveFailed"), variant: "error" }) }),
        [mutate, t],
    );

    return useMemo(() => {
        if (!report || !adsets || !links.data || noProducts) return null;
        const byId = new Map(products.map((p) => [p.id, p]));
        const guess = guessAdProducts({ campaigns: report.campaigns, ads: adsOf(adsets), links: named, products, ordered: report.productsByCampaign });
        const of = (row: AdsRow): RowProduct => {
            const sells = sellsOf(row, named);
            if (sells.kind === "unknown") {
                const guessed = byId.get(guess.rows.get(row.id) ?? "") ?? null;
                return { sells, product: guessed, guessed: guessed !== null, limit: null, reading: null };
            }
            const product = sells.kind === "product" ? (byId.get(sells.productId) ?? null) : null;
            const answer =
                sells.kind === "mixed" || !limits.data || (sells.kind === "product" && product === null)
                    ? null
                    : adLimit(product, limits.data.get(product?.id ?? ""), limits.data.get(""));
            const known = answer?.kind === "measured" || answer?.kind === "estimate" ? answer.amount : null;
            return {
                sells,
                product,
                guessed: false,
                limit: answer,
                reading: known === null ? null : readAd({ spendIqd: row.spendIqd, results: row.results, placed: row.orders?.placed ?? null, counted: row.counted }, known),
            };
        };
        return { products, of, guesses: canLink ? guess.save : [], link: canLink ? link : null, linking };
    }, [report, adsets, links.data, named, noProducts, products, limits.data, canLink, link, linking]);
}
