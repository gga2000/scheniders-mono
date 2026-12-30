import { computeBundleDiscounts, type Bundle } from "@scheniders/shared";
import { z } from "zod";
import { PHOTO_FIXES, photoEditRow } from "./edits";
import { SCENES_TO_PICK, type Scene } from "./looks";
import type { ShelfProduct } from "./shelf";

/**
 * One photo of two or three products together, for the offer that sells them
 * together (Ali, 30 Dec 2026). The offers are the store's bundles
 * (commerce.bundles); the picture is kept on the bundle and shows on the
 * product pages of its products. Shared by the phone and the server.
 */

export const OFFER_MIN = 2;
export const OFFER_MAX = 3;

const productIds = z.array(z.string()).min(OFFER_MIN).max(OFFER_MAX);

/** An offer of the store that a picture can show: switched on, of two or three products. */
export const photoOffer = z.object({
    id: z.string(),
    product_ids: productIds,
    kind: z.enum(["percent", "fixed"]),
    value: z.number(),
    image_url: z.string().optional().catch(undefined),
});
export type PhotoOffer = z.infer<typeof photoOffer>;

/** A picture that is being made, waits for a choice, or did not come. */
export const offerPicture = photoEditRow
    .pick({ id: true, set_id: true, status: true, result_url: true, failure: true, created_at: true })
    .extend({ status: z.enum(["working", "ready", "failed"]), productIds, /** The merchant's own photos it was made of. */ photos: z.array(z.string()) });
export type OfferPicture = z.infer<typeof offerPicture>;

export const offerPhotos = z.object({
    /** Whether this person may change the shop's offers. */
    open: z.boolean(),
    /** Whether the shop's plan lets it make a new offer; a picture for one it has is always possible. */
    mayCreate: z.boolean(),
    offers: z.array(photoOffer),
    /** The latest first. */
    pictures: z.array(offerPicture),
});
export type OfferPhotos = z.infer<typeof offerPhotos>;

const place = z.custom<Scene>((value) => (SCENES_TO_PICK as readonly unknown[]).includes(value));

export const startOfferPhotoBody = z.object({
    id: z.uuid(),
    /** The sitting: every try of one picture has the same. */
    setId: z.uuid(),
    products: z.array(z.object({ productId: z.uuid(), photoUrl: z.url().max(2048) })).min(OFFER_MIN).max(OFFER_MAX),
    /** Another place than the shop's own look, for this try only. */
    place: place.optional(),
    fix: z.enum(PHOTO_FIXES).optional(),
});
export type StartOfferPhoto = z.infer<typeof startOfferPhotoBody>;

/** `offerId` names the offer it goes on. Without one, an offer of these products is made, at `priceIqd` for all together. */
export const keepOfferPhotoBody = z.object({ id: z.uuid(), offerId: z.string().max(100).nullable(), priceIqd: z.number().int().positive().max(1_000_000_000).nullable() });
export type KeepOfferPhoto = z.infer<typeof keepOfferPhotoBody>;

export const clearOfferPhotoBody = z.object({ offerId: z.string().max(100) });

/** What the store's config holds, read leniently: a bundle that cannot be shown together is left out. */
export function offersToShow(bundles: unknown): PhotoOffer[] {
    if (!Array.isArray(bundles)) return [];
    return bundles.flatMap((bundle: unknown) => {
        const read = photoOffer.extend({ enabled: z.boolean().optional() }).safeParse(bundle);
        if (!read.success || read.data.enabled === false) return [];
        const { id, product_ids, kind, value, image_url } = read.data;
        return [{ id, product_ids, kind, value, image_url }];
    });
}

/** The products of an offer as the shelf has them. Null when one is gone, or sold in sizes: the store cannot sell that together. */
export function offerProducts(ids: readonly string[], shelf: ReadonlyMap<string, ShelfProduct>): ShelfProduct[] | null {
    const products = ids.flatMap((id) => shelf.get(id) ?? []);
    return products.length === ids.length && products.every(sellsTogether) ? products : null;
}

/** Whether the store can put one of it in the cart with others in one tap. */
export const sellsTogether = (product: ShelfProduct): boolean => !product.hasSizes && !product.isBox;

/** What the shopper pays for all of them, as the store counts it. */
export function offerPrice(offer: Pick<PhotoOffer, "id" | "product_ids" | "kind" | "value">, products: readonly ShelfProduct[]): { together: number; apart: number } {
    const apart = products.reduce((sum, { price }) => sum + price, 0);
    const bundle: Bundle = { id: offer.id, product_ids: offer.product_ids, kind: offer.kind, value: offer.value };
    return { apart, together: apart - computeBundleDiscounts(products.map(({ id, price }) => ({ product_id: id, price, quantity: 1 })), [bundle]).total_amount_iqd };
}

/** The offer of just these products, whatever their order. */
export const offerOf = (offers: readonly PhotoOffer[], ids: readonly string[]): PhotoOffer | null =>
    offers.find((offer) => offer.product_ids.length === ids.length && offer.product_ids.every((id) => ids.includes(id))) ?? null;

/** The tries of one picture, made in one sitting. */
export interface OfferSitting {
    id: string;
    /** Its latest try. */
    newest: string;
    productIds: readonly string[];
    /** The merchant's own photos, one for each product. */
    photos: readonly string[];
    state: "working" | "ready" | "failed";
    /** To choose from, the latest first. */
    ready: readonly { id: string; url: string }[];
    /** Another one is on its way, maybe beside ready ones. */
    working: boolean;
    /** Why the latest try brought nothing. */
    failure: "refused" | "error" | null;
}

/** The pictures by their sitting: those to choose from first, then the latest. */
export function offerSittings(pictures: readonly OfferPicture[]): OfferSitting[] {
    const sittings = new Map<string, OfferPicture[]>();
    for (const one of pictures) {
        const id = one.set_id ?? one.id;
        sittings.set(id, [...(sittings.get(id) ?? []), one]);
    }
    const place = { ready: 0, working: 1, failed: 2 };
    return [...sittings.entries()]
        .map(([id, tries]): OfferSitting => {
            const [latest] = tries;
            const ready = tries.flatMap((one) => (one.status === "ready" && one.result_url ? [{ id: one.id, url: one.result_url }] : []));
            const working = tries.some((one) => one.status === "working");
            return {
                id,
                newest: latest.id,
                productIds: latest.productIds,
                photos: latest.photos,
                state: ready.length > 0 ? "ready" : working ? "working" : "failed",
                ready,
                working,
                failure: latest.status === "failed" ? (latest.failure ?? "error") : null,
            };
        })
        .sort((a, b) => place[a.state] - place[b.state]);
}

/** What to ask for both together until the merchant writes another price: a tenth off, in whole thousands. */
export const firstPrice = (apart: number): number => (apart >= 10_000 ? Math.floor((apart * 0.9) / 1000) * 1000 : apart);
