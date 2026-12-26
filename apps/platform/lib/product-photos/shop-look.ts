import { z } from "zod";
import { isScene, PHOTO_BACKGROUNDS, placeWords, type Scene } from "./looks";

/**
 * The look of a shop: its plain background, and the place its products are
 * shown in, chosen once for every new photo (Ali's vote, 25 Dec 2026: "we need
 * to give the merhcent option to type", and "we don't want shops to have
 * similar backgrounds"). So the place is one of three:
 *   auto   Fermi's choice: a place that suits each product, in a style that is
 *          this shop's own. One of 256, by the shop and by how often it asked
 *          for another.
 *   words  the merchant's own words.
 *   scene  always the same one of our scenes.
 */

/** How the photos in a place are taken: as they are, or like a photographer's (Ali, 26 Dec 2026). */
export const PHOTO_FEELS = ["real", "pro"] as const;
export type PhotoFeel = (typeof PHOTO_FEELS)[number];
const FIRST_FEEL: PhotoFeel = "real";

/** A place as it is stored: `auto`, `words`, or a scene's name. */
const place = z.custom<"words" | Scene>((value) => value === "words" || (typeof value === "string" && isScene(value)));

export const shopLook = z.object({
    background: z.enum(PHOTO_BACKGROUNDS),
    place,
    words: z.string().nullable(),
    turn: z.number().int().min(0).max(9999),
    feel: z.enum(PHOTO_FEELS),
});
export type ShopLook = z.infer<typeof shopLook>;

export const saveShopLookBody = shopLook
    .extend({
        words: placeWords.nullable(),
        // A page that was open since before the choice existed does not send it.
        feel: z.enum(PHOTO_FEELS).default(FIRST_FEEL),
    })
    .refine((look) => (look.place === "words") === (look.words !== null), "words go with the place of that name");

export const FIRST_SHOP_LOOK: ShopLook = { background: "studio", place: "auto", words: null, turn: 0, feel: FIRST_FEEL };

export const TONES = ["sand", "sage", "rose", "burgundy", "slate", "clay", "olive", "charcoal"] as const;
export const SURFACES = ["travertine", "walnut", "marble", "concrete", "linen", "tile", "slate", "oak"] as const;
export const LIGHTS = ["golden", "morning", "lamp", "noon"] as const;

export interface ShopStyle {
    tone: (typeof TONES)[number];
    surface: (typeof SURFACES)[number];
    light: (typeof LIGHTS)[number];
}

const STYLES = TONES.length * SURFACES.length * LIGHTS.length;
/** Odd, so going on by it meets every style once before the first comes again; each step changes the tone. */
const STEP = 37;

/** The style Fermi has for a shop. Always the same for the same shop and turn. */
export function shopStyle(tenantId: string, turn: number): ShopStyle {
    // FNV-1a: shops made one after the other land far apart.
    let hash = 0x811c9dc5;
    for (const letter of tenantId) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193) >>> 0;
    // Its low bits alone, which the rest below goes by, are too much alike.
    hash ^= hash >>> 16;
    const place = (((hash >>> 0) % STYLES) + turn * STEP) % STYLES;
    return {
        tone: TONES[place % TONES.length],
        surface: SURFACES[Math.floor(place / TONES.length) % SURFACES.length],
        light: LIGHTS[Math.floor(place / (TONES.length * SURFACES.length))],
    };
}
