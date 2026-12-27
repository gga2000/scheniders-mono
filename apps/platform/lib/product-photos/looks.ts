import { z } from "zod";

/**
 * The ways a product can be shown in a photo set (Ali, 25 Dec 2026). The names
 * are in the column product_photo_edits.look; what the AI is told of each is in
 * ai/look-prompt.ts, the merchant's words for them in lib/i18n-product-photos.
 */

/** The plain colours a product can stand on. */
export const PHOTO_BACKGROUNDS = ["studio", "white", "sand", "sage", "rose", "sky"] as const;
export type PhotoBackground = (typeof PHOTO_BACKGROUNDS)[number];

/** Places. `auto` is the one the AI finds fitting for the product. */
export const SCENES = ["auto", "stone", "black", "oud", "water", "gift", "eid", "floating", "garden", "cafe", "street", "kitchen", "desk", "ramadan", "newroz", "winter"] as const;
/** Sides, on the shop's plain background. */
export const ANGLES = ["side", "above", "close", "back"] as const;
export const PHOTO_LOOKS = ["clean", ...SCENES, ...ANGLES, "words"] as const;
export type PhotoLook = (typeof PHOTO_LOOKS)[number];
export type Scene = (typeof SCENES)[number];
export type Angle = (typeof ANGLES)[number];

/** What one tap makes. */
export const SET_LOOKS = ["clean", "auto", "side", "close"] as const satisfies readonly PhotoLook[];

/** The scenes a merchant can choose from: the fitting one is in every set already. */
export const SCENES_TO_PICK = SCENES.filter((scene) => scene !== "auto");

export const isScene = (look: string): look is Scene => (SCENES as readonly string[]).includes(look);
export const isAngle = (look: PhotoLook): look is Angle => (ANGLES as readonly string[]).includes(look);
/** Whether the photo is taken in a place, and not on a plain background. */
export const isInPlace = (look: PhotoLook): boolean => look !== "clean" && !isAngle(look);

export const WORDS_MIN = 2;
export const WORDS_MAX = 120;

/**
 * The merchant's own words for the place. They go into the AI's instructions
 * between quotes, so what could end the quote or start a line of its own is
 * taken out of them.
 */
export const placeWords = z
    .string()
    .max(WORDS_MAX * 2)
    .transform((text) => text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}"“”«»`<>{}[\]\\]+/gu, " ").replace(/\s+/g, " ").trim())
    .pipe(z.string().min(WORDS_MIN).max(WORDS_MAX));
