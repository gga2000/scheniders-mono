import { NextResponse } from "next/server";
import { z } from "zod";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";
import { PHOTO_EDIT_REFUSALS, photoEditRow, type PhotoBackground, type photoEditRefused, type PhotoEditAction, type PhotoEditOffer, type PhotoEditRefusal, type StartPhotoEdit } from "../edits";
import type { PhotoLook } from "../looks";
import { photoResults, type PhotoResult, type PhotoResultAction } from "../results";
import { shopLook, type ShopLook } from "../shop-look";

/**
 * The tries, in the table product_photo_edits. The database holds every rule
 * (the limits, the wallet, which photo is on the product) and decides each
 * step in one go; this file asks it and checks the shape of what it says.
 */

const refused = z.object({ ok: z.literal(false), why: z.enum(PHOTO_EDIT_REFUSALS) });
const allowance = z.object({
    free_left: z.number().int(),
    plan_photos: z.number().int(),
    pack_left: z.number().int(),
    packs: z.array(z.object({ photos: z.number().int(), price_iqd: z.number().int() })),
    fee_iqd: z.number().int(),
    look_fee_iqd: z.number().int(),
    set_fee_iqd: z.number().int(),
    tries_each: z.number().int(),
});
export const photoStarted = z.union([
    z.object({ ok: z.literal(true), run: z.literal(true), source_url: z.string(), side_url: z.string().optional() }),
    z.object({ ok: z.literal(true), run: z.literal(false), status: photoEditRow.shape.status }),
    refused,
]);
const finished = z.object({ ok: z.boolean() });
const kept = z.union([z.object({ ok: z.literal(true), fee_iqd: z.number().int(), free_left: z.number().int(), pack_left: z.number().int(), drop: z.array(z.string()) }), refused]);
const bought = z.union([z.object({ ok: z.literal(true), pack_left: z.number().int() }), refused]);
const dismissed = z.object({ ok: z.literal(true), drop: z.array(z.string()) });
const restored = z.union([z.object({ ok: z.literal(true) }), refused]);

export function read<T>(shape: z.ZodType<T>, { data, error }: { data: unknown; error: { message: string } | null }): T {
    if (error) throw new Error(`product photo edits: ${error.message}`);
    return shape.parse(data);
}

/** What the shop may still have made. */
export async function photoAllowance(tenantId: string): Promise<Omit<PhotoEditOffer, "on" | "shopLook">> {
    const left = read(allowance, await createTypedSupabaseServiceClient().rpc("photo_edit_allowance", { p_tenant: tenantId }));
    return {
        freeLeft: left.free_left,
        planPhotos: left.plan_photos,
        packLeft: left.pack_left,
        packs: left.packs.map(({ photos, price_iqd }) => ({ photos, priceIqd: price_iqd })),
        feeIqd: left.fee_iqd,
        lookFeeIqd: left.look_fee_iqd,
        setFeeIqd: left.set_fee_iqd,
        triesEach: left.tries_each,
    };
}

/** Opens a try. `run` is true once for each id, for the call that has to make the photo. */
export async function startTry(shop: { tenantId: string; userId: string }, edit: StartPhotoEdit, seasonEnds: string | null = null): Promise<z.infer<typeof photoStarted>> {
    return read(photoStarted, await createTypedSupabaseServiceClient().rpc("start_photo_edit", {
        p_tenant: shop.tenantId,
        p_user: shop.userId,
        p_id: edit.id,
        p_product: edit.productId,
        p_photo: edit.photoUrl,
        p_background: edit.background,
        p_look: edit.look,
        p_words: edit.words,
        p_side: edit.sideUrl,
        p_set: edit.setId,
        p_in_set: edit.inSet,
        p_fix: edit.fix,
        p_season_ends: seasonEnds ?? undefined,
    }));
}

const startedMany = z.array(z.intersection(z.object({ id: z.string() }), photoStarted));

/** Opens a try for each photo, all of one look. Says for each whether it has to be made, as startTry does. */
export async function startTries(
    shop: { tenantId: string; userId: string },
    { photos, background, look, seasonEnds }: { photos: readonly { id: string; productId: string; photoUrl: string }[]; background: PhotoBackground; look: PhotoLook; seasonEnds: string | null },
): Promise<z.infer<typeof startedMany>> {
    return read(startedMany, await createTypedSupabaseServiceClient().rpc("start_photo_edits", {
        p_tenant: shop.tenantId,
        p_user: shop.userId,
        p_photos: photos.map(({ id, productId, photoUrl }) => ({ id, product: productId, photo: photoUrl })),
        p_background: background,
        p_look: look,
        p_season_ends: seasonEnds ?? undefined,
    }));
}

/** The look the shop chose for its photos. Null until it did. */
export async function readShopLook(tenantId: string): Promise<ShopLook | null> {
    const { data, error } = await createTypedSupabaseServiceClient().from("photo_shop_looks").select("background, place, words, turn, feel").eq("tenant_id", tenantId).maybeSingle();
    if (error) throw new Error(`product photo edits: ${error.message}`);
    return data && shopLook.parse(data);
}

export async function saveShopLook(shop: { tenantId: string; userId: string }, look: ShopLook): Promise<void> {
    const { error } = await createTypedSupabaseServiceClient()
        .from("photo_shop_looks")
        .upsert({ tenant_id: shop.tenantId, ...look, updated_by: shop.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error(`product photo edits: ${error.message}`);
}

/** Writes down how a try ended. False when it does not wait for an answer any more. */
export async function finishTry(id: string, outcome: { photo: string } | { failure: "refused" | "error" }): Promise<boolean> {
    return read(finished, await createTypedSupabaseServiceClient().rpc("finish_photo_edit", {
        p_id: id,
        p_result: "photo" in outcome ? outcome.photo : null,
        p_failure: "failure" in outcome ? outcome.failure : null,
    })).ok;
}

/** Lets the person who asked for this photo know, once nothing they asked for is still being made. */
export async function tellPhotosReady(id: string): Promise<void> {
    const { error } = await createTypedSupabaseServiceClient().rpc("tell_photos_ready", { p_id: id });
    if (error) throw new Error(`product photo edits: ${error.message}`);
}

export type Decision =
    /** `answer` is for the phone, `drop` the files nobody needs any more. */
    | { ok: true; answer: { feeIqd: number; freeLeft: number; packLeft: number } | Record<string, never>; drop: string[] }
    | { ok: false; why: PhotoEditRefusal };

/** Uses the photos of one sitting that the merchant ticked: all of them, or none when the wallet is short. */
export async function keepTries(tenantId: string, ids: string[]): Promise<Decision> {
    const said = read(kept, await createTypedSupabaseServiceClient().rpc("keep_photo_edits", { p_tenant: tenantId, p_ids: ids }));
    return said.ok ? { ok: true, answer: { feeIqd: said.fee_iqd, freeLeft: said.free_left, packLeft: said.pack_left }, drop: said.drop } : said;
}

/** Buys a pack from the wallet. The same id buys it once. */
export async function buyPack(shop: { tenantId: string; userId: string }, id: string, photos: number): Promise<z.infer<typeof bought>> {
    return read(bought, await createTypedSupabaseServiceClient().rpc("buy_photo_pack", { p_tenant: shop.tenantId, p_user: shop.userId, p_id: id, p_photos: photos }));
}

/** What the merchant chose for a new photo. Sent twice, it counts once. */
export async function decideTry(tenantId: string, id: string, action: PhotoEditAction): Promise<Decision> {
    const db = createTypedSupabaseServiceClient();
    const one = { p_tenant: tenantId, p_id: id };
    switch (action) {
        case "keep":
            return keepTries(tenantId, [id]);
        case "dismiss":
            return { ok: true, answer: {}, drop: read(dismissed, await db.rpc("dismiss_photo_edit", one)).drop };
        case "restore": {
            const said = read(restored, await db.rpc("restore_photo_edit", one));
            return said.ok ? { ok: true, answer: {}, drop: [] } : said;
        }
    }
}

/** The shop's new main photos with what each sold, the latest change first. */
export async function readPhotoResults(tenantId: string): Promise<PhotoResult[]> {
    return read(photoResults, await createTypedSupabaseServiceClient().rpc("photo_results", { p_tenant: tenantId }));
}

/** Starts or stops a fair test, or brings the photo before back. Sent twice, it counts once. */
export async function decidePhotoResult(tenantId: string, { id, action }: { id: string; action: PhotoResultAction }): Promise<z.infer<typeof restored>> {
    return read(restored, await createTypedSupabaseServiceClient().rpc("decide_photo_change", { p_tenant: tenantId, p_id: id, p_action: action }));
}

/** The no of the photo routes. The phone has its own words for each code. */
export function photoRefusal(code: PhotoEditRefusal): NextResponse<z.infer<typeof photoEditRefused>> {
    return NextResponse.json({ error: `Photo edit refused: ${code}`, code }, { status: 409 });
}
