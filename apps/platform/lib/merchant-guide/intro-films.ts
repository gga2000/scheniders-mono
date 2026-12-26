// =====================================================================
// Merchant guide: the intro film, which shop it shows and who saw it
// =====================================================================
// The intro's morning chapter shows a shop with the night's orders
// waiting. A merchant should see their own kind of shop there (Ali, 24
// Dec: "impress the merchant"), so the chapter has one clip per kind of
// goods, picked from what the shop said it sells at signup
// (tenants.business_types, in the order ticked). Kinds without their own
// clip keep the perfume shop, Fermi's first store.
//
// The film plays once per person: once watched (or skipped to its end),
// a reload before the welcome questions goes straight to them, with the
// day's orders the merchant picked on the film kept.
// =====================================================================

import { z } from "zod";
import { ORDERS_BANDS, type OrdersBand } from "./value";

/** The perfume shop: the morning chapter's clip when nothing ticked has its own. */
export const DEFAULT_SHOP_FILM = "shop";

/** public/onboarding/<clip>.mp4 for each kind of goods that has its own morning shop. */
const SHOP_FILM_BY_TYPE: Readonly<Record<string, string>> = {
    perfume: DEFAULT_SHOP_FILM,
    clothing: "shop-clothing",
    accessories: "shop-clothing",
    beauty: "shop-beauty",
    electronics: "shop-electronics",
};

/** The morning chapter's clip: the first ticked kind of goods that has one, else the perfume shop. */
export function shopFilmFor(businessTypes: readonly string[]): string {
    for (const type of businessTypes) {
        const film = SHOP_FILM_BY_TYPE[type];
        if (film) return film;
    }
    return DEFAULT_SHOP_FILM;
}

/** A keeper dressing the window at night: a shop of no one trade. */
const ANY_SHOP_FILM = "day-look";

/** The shop beside the last sign-up question: the trade's own morning, else the window. `at` is the part a narrow frame keeps. */
export function signupShopFilm(trade: string | undefined): { film: string; at: string } {
    const own = trade && SHOP_FILM_BY_TYPE[trade];
    return own ? { film: own, at: "object-[6%_50%]" } : { film: ANY_SHOP_FILM, at: "object-[72%_50%]" };
}

const SEEN_KEY = "fermiGuideIntro";
const seenSchema = z.object({ band: z.enum(ORDERS_BANDS).nullable() });

/** The intro, watched on this device: «كم طلب يجيك باليوم؟» as answered on it (null when left). */
export interface IntroSeen {
    band: OrdersBand | null;
}

const seenKey = (tenantId: string, userId: string): string => `${SEEN_KEY}:${tenantId}:${userId}`;

/** Whether this person already watched the intro on this device; null when not. */
export function readIntroSeen(tenantId: string, userId: string): IntroSeen | null {
    let raw: string | null;
    try {
        raw = window.localStorage.getItem(seenKey(tenantId, userId));
    } catch {
        // Storage blocked (private mode, policy): the film is remembered for this visit only.
        return null;
    }
    if (raw === null) return null;
    let stored: unknown;
    try {
        stored = JSON.parse(raw);
    } catch {
        // Not something this page wrote: as if the film was never seen.
        return null;
    }
    const seen = seenSchema.safeParse(stored);
    return seen.success ? seen.data : null;
}

export function writeIntroSeen(tenantId: string, userId: string, seen: IntroSeen): void {
    try {
        window.localStorage.setItem(seenKey(tenantId, userId), JSON.stringify(seen));
    } catch {
        // Same: nothing to keep it in.
    }
}

/** The guide is replayed from its start (?guide=start): the film plays again. */
export function forgetIntroSeen(tenantId: string, userId: string): void {
    try {
        window.localStorage.removeItem(seenKey(tenantId, userId));
    } catch {
        // Same: nothing was kept.
    }
}
