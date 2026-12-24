// =====================================================================
// Starter photos per kind of shop
// =====================================================================
// The original look (and the Signature direction under it) opens with the
// perfume store's own photos: the big top photo, the two category cards
// and the about photo. A shop of another trade gets photos of its own
// trade in those four spots instead (Ali, 18 Dec 2026), so a toy shop
// does not open on a perfume bottle. The about page's top card, which the
// original store leaves plain, gets a photo too, perfume shops included. They are still starter photos: they
// sit under tenant-assets/store-templates/, so the editor asks the merchant
// to swap them for their own (findStarterPhotos in @scheniders/shared).
//
// Made cheaply with AI (Muse Image 2.0 via Higgsfield, 24 Dec 2026), one
// photo per spot. Names carry a content hash, so a new photo is a new file:
// no cache serves the old one, and a store already using the old one keeps it.
// =====================================================================

import { findStarterPhotos, type StoreConfigV2 } from "@scheniders/shared";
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
        hero: `${P}kids/hero-9cf7b97af3.webp`,
        about: `${P}kids/about-37403297ef.webp`,
        spotlights: [`${P}kids/spot-1-36ca3ac636.webp`, `${P}kids/spot-2-fa6a97f977.webp`],
    },
    booking: {
        hero: `${P}booking/hero-46890e141f.webp`,
        about: `${P}booking/about-274b772768.webp`,
        spotlights: [`${P}booking/spot-1-782863cd12.webp`, `${P}booking/spot-2-a29851c142.webp`],
    },
    coffee: {
        hero: `${P}coffee/hero-b35ae7eb68.webp`,
        about: `${P}coffee/about-88f1a38530.webp`,
        spotlights: [`${P}coffee/spot-1-976fa7ff6c.webp`, `${P}coffee/spot-2-796966f569.webp`],
    },
    fashion: {
        hero: `${P}fashion/hero-3c43c621f7.webp`,
        about: `${P}fashion/about-d6718f4780.webp`,
        spotlights: [`${P}fashion/spot-1-89b2601d46.webp`, `${P}fashion/spot-2-9617c85165.webp`],
    },
    beauty: {
        hero: `${P}beauty/hero-c1de727f91.webp`,
        about: `${P}beauty/about-17bd65bcbf.webp`,
        spotlights: [`${P}beauty/spot-1-86aff61986.webp`, `${P}beauty/spot-2-040deeb7a5.webp`],
    },
    electronics: {
        hero: `${P}electronics/hero-ea14807fb0.webp`,
        about: `${P}electronics/about-ad6dabc663.webp`,
        spotlights: [`${P}electronics/spot-1-016d361699.webp`, `${P}electronics/spot-2-89cd03704b.webp`],
    },
    food: {
        hero: `${P}food/hero-76c7144c2c.webp`,
        about: `${P}food/about-220a175bab.webp`,
        spotlights: [`${P}food/spot-1-c6c201987b.webp`, `${P}food/spot-2-5c4ae69c71.webp`],
    },
    services: {
        hero: `${P}services/hero-3e0b7083ac.webp`,
        about: `${P}services/about-4e4f3d1b3f.webp`,
        spotlights: [`${P}services/spot-1-6da3af8db2.webp`, `${P}services/spot-2-feb85018ae.webp`],
    },
    furniture: {
        hero: `${P}furniture/hero-79263c4e2d.webp`,
        about: `${P}furniture/about-c3fe3095a8.webp`,
        spotlights: [`${P}furniture/spot-1-39584b1fd2.webp`, `${P}furniture/spot-2-ff1768b81c.webp`],
    },
    gifts: {
        hero: `${P}gifts/hero-994cee48bb.webp`,
        about: `${P}gifts/about-b45d44467c.webp`,
        spotlights: [`${P}gifts/spot-1-ea009e9e7d.webp`, `${P}gifts/spot-2-ba741e4db8.webp`],
    },
    general: {
        hero: `${P}general/hero-ec17c44588.webp`,
        about: `${P}general/about-390b03a40d.webp`,
        spotlights: [`${P}general/spot-1-1609382bfd.webp`, `${P}general/spot-2-f7a46e82b4.webp`],
    },
};

/** The photo behind the about page's top card, by content pack id. */
export const PACK_ABOUT_PAGE_PHOTOS: Readonly<Record<string, string>> = {
    kids: `${P}kids/about-page-103d16ebce.webp`,
    booking: `${P}booking/about-page-7248d9238a.webp`,
    coffee: `${P}coffee/about-page-13bad023bd.webp`,
    fashion: `${P}fashion/about-page-3c69403d80.webp`,
    beauty: `${P}beauty/about-page-c81f1b2c87.webp`,
    electronics: `${P}electronics/about-page-02299ab64f.webp`,
    food: `${P}food/about-page-163931efa3.webp`,
    services: `${P}services/about-page-5167cf1f2f.webp`,
    furniture: `${P}furniture/about-page-1beeb1fd9d.webp`,
    gifts: `${P}gifts/about-page-7322623370.webp`,
    general: `${P}general/about-page-6e8ffb2ebf.webp`,
    perfume: `${P}perfume/about-page-1b34c95c92.webp`,
};

/** A pack's entry; the beauty showcase reads as beauty. */
function forPack<T>(table: Readonly<Record<string, T>>, packId: string | undefined): T | undefined {
    if (!packId) return undefined;
    return table[packId] ?? (packId.startsWith("beauty") ? table.beauty : undefined);
}

/** The four home photos for a pack id. */
export function packStarterPhotos(packId: string | undefined): PackStarterPhotos | undefined {
    return forPack(PACK_STARTER_PHOTOS, packId);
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
 * is left alone, so it is safe on a store already in use. The about page's
 * top card is filled only in a look that opens on starter photos: a look
 * that ships without photos stays without them.
 */
export function applyPackStarterPhotos(cfg: StoreConfigV2, packId: string | undefined): void {
    const aboutPage = forPack(PACK_ABOUT_PAGE_PHOTOS, packId);
    if (aboutPage && findStarterPhotos(cfg).length > 0) {
        const about = cfg.pages.find((p) => p.page_id === "about");
        const card = about?.sections.find((s) => s.type === "hero_card_float");
        if (card && !card.base.bg_image_url) card.base = { ...card.base, bg_image_url: aboutPage };
    }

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
