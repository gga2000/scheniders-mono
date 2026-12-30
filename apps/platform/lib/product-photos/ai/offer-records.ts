import { z } from "zod";
import { shopHasFeature } from "@/lib/plan-gate";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";
import { GIVE_UP_MS } from "../edit-groups";
import { PHOTO_EDIT_REFUSALS } from "../edits";
import { offerPicture, offersToShow, type KeepOfferPhoto, type OfferPhotos, type OfferPicture, type PhotoOffer, type StartOfferPhoto } from "../offers";
import { photoStarted, read } from "./records";

/** The pictures of offers, in the same table as every other try (look `together`), and the offers they go on, in the store's config. */

/** Older tries that nobody decided are not shown any more. */
const SHOWN_DAYS = 30;

const refused = z.object({ ok: z.literal(false), why: z.enum(PHOTO_EDIT_REFUSALS) });
const startedTogether = z.union([z.object({ ok: z.literal(true), run: z.literal(true), product: z.string(), photos: z.array(z.string()).min(2) }), photoStarted]);
const keptOnOffer = z.union([
    z.object({ ok: z.literal(true), fee_iqd: z.number().int(), free_left: z.number().int(), pack_left: z.number().int(), drop: z.array(z.string()), bundles: z.array(z.unknown()) }),
    refused,
]);
const cleared = z.object({ ok: z.literal(true), bundles: z.array(z.unknown()) });

const together = z.array(z.object({ product: z.string(), photo: z.string() }));

export async function readOfferPhotos(tenantId: string): Promise<Omit<OfferPhotos, "open">> {
    const db = createTypedSupabaseServiceClient();
    const [store, plan, tries] = await Promise.all([
        db.from("tenants").select("bundles:store_config_v2->commerce->bundles").eq("id", tenantId).single(),
        shopHasFeature(db, tenantId, "store.growth"),
        db
            .from("product_photo_edits")
            .select("id, product_id, set_id, source_url, with_photos, status, result_url, failure, created_at")
            .eq("tenant_id", tenantId)
            .eq("look", "together")
            .in("status", ["working", "ready", "failed"])
            .gte("created_at", new Date(Date.now() - SHOWN_DAYS * 86_400_000).toISOString())
            .order("created_at", { ascending: false })
            .limit(100),
    ]);
    if (store.error) throw new Error(`offer pictures: ${store.error.message}`);
    if (tries.error) throw new Error(`offer pictures: ${tries.error.message}`);
    if (!plan.ok) throw new Error(`offer pictures: ${plan.error}`);
    return {
        mayCreate: plan.allowed,
        offers: offersToShow(store.data.bundles),
        pictures: tries.data.map(({ product_id, source_url, with_photos, ...known }): OfferPicture => {
            const lost = known.status === "working" && Date.now() - Date.parse(known.created_at) > GIVE_UP_MS;
            const row = lost ? { ...known, status: "failed", failure: "error" } : known;
            const others = together.parse(with_photos);
            return offerPicture.parse({ ...row, productIds: [product_id, ...others.map(({ product }) => product)], photos: [source_url, ...others.map(({ photo }) => photo)] });
        }),
    };
}

/** Opens a try of an offer's picture. With `run`, the photos come in the order they are sent to the AI. */
export async function startOfferTry(shop: { tenantId: string; userId: string }, { id, setId, products, fix }: StartOfferPhoto, background: string): Promise<z.infer<typeof startedTogether>> {
    return read(startedTogether, await createTypedSupabaseServiceClient().rpc("start_offer_photo", {
        p_tenant: shop.tenantId,
        p_user: shop.userId,
        p_id: id,
        p_set: setId,
        p_photos: products.map(({ productId, photoUrl }) => ({ product: productId, photo: photoUrl })),
        p_background: background,
        p_fix: fix,
    }));
}

/** Puts a picture on its offer, live and in the draft of the store, and makes the offer first where there is none. */
export async function keepOfferTry(tenantId: string, { id, offerId, priceIqd }: KeepOfferPhoto) {
    const said = read(keptOnOffer, await createTypedSupabaseServiceClient().rpc("keep_offer_photo", { p_tenant: tenantId, p_id: id, p_offer: offerId, p_price: priceIqd }));
    if (!said.ok) return said;
    return { ok: true as const, drop: said.drop, answer: { feeIqd: said.fee_iqd, freeLeft: said.free_left, packLeft: said.pack_left, bundles: said.bundles } };
}

/** Takes the picture off an offer; the offer stays. Answers with the store's bundles as they are now. */
export async function clearOfferPicture(tenantId: string, offerId: PhotoOffer["id"]): Promise<unknown[]> {
    return read(cleared, await createTypedSupabaseServiceClient().rpc("clear_offer_photo", { p_tenant: tenantId, p_offer: offerId })).bundles;
}
