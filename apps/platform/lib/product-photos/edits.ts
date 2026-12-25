import { z } from "zod";

/**
 * Professional photos: the AI makes a clean shop photo out of a phone photo
 * (Ali's note on his picks, Dec 2026). One row per try, in product_photo_edits.
 * These names are shared by the phone, the server and the database.
 */

export const PHOTO_BACKGROUNDS = ["studio", "white", "sand"] as const;
export type PhotoBackground = (typeof PHOTO_BACKGROUNDS)[number];

/** The exact colour behind the product, the same in every photo of a shop. */
export const BACKGROUND_COLOR: Record<PhotoBackground, string> = {
    studio: "#ece6da",
    white: "#ffffff",
    sand: "#e8cfa6",
};

export const photoEditRow = z.object({
    id: z.string(),
    product_id: z.string(),
    source_url: z.string(),
    replaces_url: z.string(),
    background: z.enum(PHOTO_BACKGROUNDS),
    status: z.enum(["working", "ready", "failed", "kept", "dismissed", "restored"]),
    result_url: z.string().nullable(),
    failure: z.enum(["refused", "error"]).nullable(),
    created_at: z.string(),
});
export type PhotoEditRow = z.infer<typeof photoEditRow>;

/** What the shop may still make this month. `on` is false where the tool is switched off. */
export const photoEditOffer = z.object({
    on: z.boolean(),
    freeLeft: z.number().int(),
    feeIqd: z.number().int(),
    triesEach: z.number().int(),
});
export type PhotoEditOffer = z.infer<typeof photoEditOffer>;

export const startPhotoEditBody = z.object({
    id: z.uuid(),
    productId: z.uuid(),
    /** The photo that is on the product now. */
    photoUrl: z.url().max(2048),
    background: z.enum(PHOTO_BACKGROUNDS),
});
export type StartPhotoEdit = z.infer<typeof startPhotoEditBody>;

export const decidePhotoEditBody = z.object({ action: z.enum(["keep", "dismiss", "restore"]) });
export type PhotoEditAction = z.infer<typeof decidePhotoEditBody>["action"];

/** Why the server said no, in words the screens have a line for. */
export const PHOTO_EDIT_REFUSALS = ["gone", "tries", "month", "busy", "demo", "off", "not_ready", "wallet", "changed"] as const;
export type PhotoEditRefusal = (typeof PHOTO_EDIT_REFUSALS)[number];
export const photoEditRefused = z.object({ error: z.string(), code: z.enum(PHOTO_EDIT_REFUSALS) });
