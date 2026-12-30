/**
 * Starter photos: the template photos a new store opens with (the original
 * store's own pictures, hosted under `tenant-assets/store-templates/`, and the
 * campaign and about photos some looks carry beside their example goods).
 * The merchant is asked to swap each one for their own; this finds the ones
 * still showing. Icons (SVG) are generic and are not starter photos, and
 * neither are the scenes a look is built on.
 */

import type { PageId, StoreConfigV2 } from "./types/store-config-v2";

const STARTER_PHOTO = /\/tenant-assets\/store-templates\/[^"'\s]+\.(?:webp|jpe?g|png|avif)(?:\?[^"'\s]*)?$/i;
const LOOK_STARTER_PHOTO = /^\/example-products\/looks\/\w+\/(?:about|campaign|walk)\.webp$/;

/** True for the URL of a template's starter photo. */
export function isStarterPhoto(url: string): boolean {
    return STARTER_PHOTO.test(url) || LOOK_STARTER_PHOTO.test(url);
}

export interface StarterPhotoSpot {
    page_id: PageId;
    section_id: string;
    section_type: string;
    /** The section's top-level field that holds the photo(s). */
    field: string;
    /** How many starter photos sit under that field. */
    count: number;
    /** The first of them, for a thumbnail. */
    url: string;
}

function collect(value: unknown, into: string[]): void {
    if (typeof value === "string") {
        if (isStarterPhoto(value)) into.push(value);
    } else if (Array.isArray(value)) {
        for (const v of value) collect(v, into);
    } else if (value && typeof value === "object") {
        for (const v of Object.values(value)) collect(v, into);
    }
}

/**
 * Every shown section field that still holds a starter photo, in page
 * order. Hidden sections are skipped: a shopper never sees them.
 */
export function findStarterPhotos(cfg: StoreConfigV2): StarterPhotoSpot[] {
    const spots: StarterPhotoSpot[] = [];
    for (const page of cfg.pages) {
        for (const section of page.sections) {
            if (section.enabled === false) continue;
            for (const [field, value] of Object.entries(section.base)) {
                const urls: string[] = [];
                collect(value, urls);
                const [url] = urls;
                if (url !== undefined) {
                    spots.push({ page_id: page.page_id, section_id: section.id, section_type: section.type, field, count: urls.length, url });
                }
            }
        }
    }
    return spots;
}

/**
 * The spots to ask the merchant about. Only a store seeded from a template
 * (it carries `template`) is asked: a store whose photos were its own from
 * the start, such as the original store itself, never is.
 */
export function starterPhotosToSwap(cfg: StoreConfigV2): StarterPhotoSpot[] {
    return cfg.template ? findStarterPhotos(cfg) : [];
}
