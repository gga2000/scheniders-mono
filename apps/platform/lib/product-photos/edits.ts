import { z } from "zod";
import { PHOTO_LOOKS, placeWords } from "./looks";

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
    /** How it shows the product: `clean` takes the place of the photo it was made of, any other look is added beside it. */
    look: z.enum(PHOTO_LOOKS),
    words: z.string().nullable(),
    /** The sitting it was made in; null for a clean photo made alone. */
    set_id: z.string().nullable(),
    in_set: z.boolean(),
    status: z.enum(["working", "ready", "failed", "kept", "dismissed", "restored"]),
    result_url: z.string().nullable(),
    failure: z.enum(["refused", "error"]).nullable(),
    created_at: z.string(),
});
export type PhotoEditRow = z.infer<typeof photoEditRow>;

/** What the shop may still make. `on` is false where the tool is switched off. */
export const photoEditOffer = z.object({
    on: z.boolean(),
    /** What costs nothing now: the plan's photos of this month and the five every shop has. */
    freeLeft: z.number().int(),
    /** Photos that come with the plan every month. */
    planPhotos: z.number().int(),
    /** Photos left of the packs the shop bought. They pay for any look but a clean one, which costs less by itself. */
    packLeft: z.number().int(),
    /** The packs this person may buy; none for whoever may not spend the shop's money. */
    packs: z.array(z.object({ photos: z.number().int().positive(), priceIqd: z.number().int().positive() })),
    /** For a clean photo. */
    feeIqd: z.number().int(),
    /** For a photo of any other look. */
    lookFeeIqd: z.number().int(),
    /** The most the four of a set cost together. */
    setFeeIqd: z.number().int(),
    triesEach: z.number().int(),
});
export type PhotoEditOffer = z.infer<typeof photoEditOffer>;
export type PhotoPack = PhotoEditOffer["packs"][number];

const photoOnProduct = z.url().max(2048);

export const startPhotoEditBody = z
    .object({
        id: z.uuid(),
        productId: z.uuid(),
        /** The photo that is on the product now. */
        photoUrl: photoOnProduct,
        background: z.enum(PHOTO_BACKGROUNDS),
        look: z.enum(PHOTO_LOOKS).default("clean"),
        /** The merchant's own words for the place, with the look `words`. */
        words: placeWords.optional(),
        /** A second photo on the product, of another side. */
        sideUrl: photoOnProduct.optional(),
        setId: z.uuid().optional(),
        /** One of the four of the set, which share one price. */
        inSet: z.boolean().default(false),
    })
    .refine((edit) => (edit.look === "words") === (edit.words !== undefined), "words go with the look of that name")
    .refine((edit) => edit.look !== "back" || edit.sideUrl !== undefined, "a back view needs a photo of the back")
    .refine((edit) => edit.setId !== undefined || (edit.look === "clean" && !edit.inSet), "a photo of a set names it")
    .refine((edit) => !(edit.inSet && edit.look === "words"), "own words are not one of the four");
export type StartPhotoEdit = z.infer<typeof startPhotoEditBody>;
/** The same as the phone sends it: a clean photo made alone names no look. */
export type StartPhotoEditRequest = z.input<typeof startPhotoEditBody>;

/** The photos of one sitting that the merchant uses together. */
export const keepPhotoEditsBody = z.object({ ids: z.array(z.uuid()).min(1).max(40) });

/** `id` is made on the phone, so a pack whose answer was lost is not bought twice. */
export const buyPhotoPackBody = z.object({ id: z.uuid(), photos: z.number().int().positive().max(1000) });

export const decidePhotoEditBody = z.object({ action: z.enum(["keep", "dismiss", "restore"]) });
export type PhotoEditAction = z.infer<typeof decidePhotoEditBody>["action"];

/** Why the server said no, in words the screens have a line for. */
export const PHOTO_EDIT_REFUSALS = ["gone", "tries", "free", "month", "busy", "demo", "off", "not_ready", "wallet", "changed"] as const;
export type PhotoEditRefusal = (typeof PHOTO_EDIT_REFUSALS)[number];
export const photoEditRefused = z.object({ error: z.string(), code: z.enum(PHOTO_EDIT_REFUSALS) });
