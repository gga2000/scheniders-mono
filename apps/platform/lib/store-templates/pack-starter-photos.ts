// =====================================================================
// Starter photos per kind of shop
// =====================================================================
// The original look (and the Signature direction under it) opens with the
// perfume store's own photos: the big top photo, the two category cards
// and the about photo. A shop of another trade gets photos of its own
// trade in those four spots instead (Ali, 18 Dec 2026), so a toy shop
// does not open on a perfume bottle. They are still starter photos: they
// sit under tenant-assets/store-templates/, so the editor asks the merchant
// to swap them for their own (findStarterPhotos in @scheniders/shared).
//
// Made cheaply with AI (Z Image via Higgsfield) for the top and about
// photos; the category cards are crops of the trade's example product
// photos (apps/storefront/public/example-products). Coffee and food use
// example photos in all four spots. Names carry a content hash, so a new
// photo is a new file and no cache ever serves the old one.
// =====================================================================

import type { StoreConfigV2 } from "@scheniders/shared";
import { SIGNATURE_STARTER_PHOTOS } from "./scheniders-signature";

const P =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/packs/";

export interface PackStarterPhotos {
    hero: string;
    about: string;
    spotlights: readonly [string, string];
}

/** By content pack id. The perfume pack keeps the original store's photos. */
export const PACK_STARTER_PHOTOS: Readonly<Record<string, PackStarterPhotos>> = {
    kids: {
        hero: `${P}kids/hero-15c7441363.webp`,
        about: `${P}kids/about-6744f772e4.webp`,
        spotlights: [`${P}kids/spot-1-05550383a6.webp`, `${P}kids/spot-2-5b207c2d39.webp`],
    },
    booking: {
        hero: `${P}booking/hero-98870c4871.webp`,
        about: `${P}booking/about-aab4bd8cfc.webp`,
        spotlights: [`${P}booking/spot-1-0f9f1b4883.webp`, `${P}booking/spot-2-4937c0fda2.webp`],
    },
    coffee: {
        hero: `${P}coffee/hero-249ca01a89.webp`,
        about: `${P}coffee/about-a528e79b1a.webp`,
        spotlights: [`${P}coffee/spot-1-41e90abecd.webp`, `${P}coffee/spot-2-1128cfdd38.webp`],
    },
    fashion: {
        hero: `${P}fashion/hero-3e3494c2cc.webp`,
        about: `${P}fashion/about-15e2a2336a.webp`,
        spotlights: [`${P}fashion/spot-1-05ddf6345c.webp`, `${P}fashion/spot-2-528841921d.webp`],
    },
    beauty: {
        hero: `${P}beauty/hero-1062b3dff3.webp`,
        about: `${P}beauty/about-f03007d200.webp`,
        spotlights: [`${P}beauty/spot-1-e9023440e2.webp`, `${P}beauty/spot-2-1b5faafb31.webp`],
    },
    electronics: {
        hero: `${P}electronics/hero-c6c8479f9a.webp`,
        about: `${P}electronics/about-852af6180b.webp`,
        spotlights: [`${P}electronics/spot-1-4dc11ee628.webp`, `${P}electronics/spot-2-e6e075e4bb.webp`],
    },
    food: {
        hero: `${P}food/hero-53295d9b60.webp`,
        about: `${P}food/about-eb1f8ad404.webp`,
        spotlights: [`${P}food/spot-1-d20e5d17bf.webp`, `${P}food/spot-2-f5e8b3727d.webp`],
    },
    services: {
        hero: `${P}services/hero-ddc6721606.webp`,
        about: `${P}services/about-710fa29d1e.webp`,
        spotlights: [`${P}services/spot-1-10441c5e00.webp`, `${P}services/spot-2-4cdab63dd7.webp`],
    },
    furniture: {
        hero: `${P}furniture/hero-047c5df1ac.webp`,
        about: `${P}furniture/about-45a78a061c.webp`,
        spotlights: [`${P}furniture/spot-1-0a3720fe94.webp`, `${P}furniture/spot-2-80e9c21c4c.webp`],
    },
    gifts: {
        hero: `${P}gifts/hero-2084346d18.webp`,
        about: `${P}gifts/about-93c175664a.webp`,
        spotlights: [`${P}gifts/spot-1-e9d3393ffe.webp`, `${P}gifts/spot-2-65297daf69.webp`],
    },
    general: {
        hero: `${P}general/hero-9336efd8a4.webp`,
        about: `${P}general/about-59d4a4ebd0.webp`,
        spotlights: [`${P}general/spot-1-1abb496210.webp`, `${P}general/spot-2-f56ca224c8.webp`],
    },
};

/** The photos for a pack id; the beauty showcase reads as beauty. */
export function packStarterPhotos(packId: string | undefined): PackStarterPhotos | undefined {
    if (!packId) return undefined;
    return PACK_STARTER_PHOTOS[packId] ?? (packId.startsWith("beauty") ? PACK_STARTER_PHOTOS.beauty : undefined);
}

function swapDeep(value: unknown, swaps: ReadonlyMap<string, string>): unknown {
    if (typeof value === "string") return swaps.get(value) ?? value;
    if (Array.isArray(value)) return value.map((v) => swapDeep(v, swaps));
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapDeep(v, swaps)]));
    }
    return value;
}

/**
 * Put the pack's own photos where the config still shows the original
 * store's, IN PLACE. Any other photo (a merchant's own, another look's)
 * is left alone, so it is safe on a store already in use.
 */
export function applyPackStarterPhotos(cfg: StoreConfigV2, packId: string | undefined): void {
    const photos = packStarterPhotos(packId);
    if (!photos) return;
    const swaps = new Map<string, string>([
        [SIGNATURE_STARTER_PHOTOS.hero, photos.hero],
        [SIGNATURE_STARTER_PHOTOS.about, photos.about],
        [SIGNATURE_STARTER_PHOTOS.spotlights[0], photos.spotlights[0]],
        [SIGNATURE_STARTER_PHOTOS.spotlights[1], photos.spotlights[1]],
    ]);
    for (const page of cfg.pages) {
        for (const section of page.sections) {
            section.base = swapDeep(section.base, swaps) as typeof section.base;
        }
    }
}
