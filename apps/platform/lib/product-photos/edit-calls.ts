import { z } from "zod";
import { authedFetch, readApiJson } from "@/lib/authed-fetch";
import { PHOTO_EDIT_REFUSALS, photoEditOffer, photoEditRefused, type PhotoEditAction, type PhotoEditOffer, type PhotoEditRefusal, type StartMany, type StartPhotoEditRequest } from "./edits";
import { offerPhotos, type KeepOfferPhoto, type OfferPhotos, type StartOfferPhoto } from "./offers";
import { photoResults, type PhotoResult, type PhotoResultAction } from "./results";
import { shopLook, type ShopLook } from "./shop-look";

/** The phone's side of app/api/products/photo-edits. Every call may be sent again: the server does it once. */
const PATH = "/api/products/photo-edits";
/** No answer after this long counts as a dropped line. */
const ANSWER_MS = 20_000;

/** The server understood and said no: sending it again changes nothing. */
export class PhotoEditRefused extends Error {
    constructor(readonly code: PhotoEditRefusal) {
        super(`photo edit refused: ${code}`);
        this.name = "PhotoEditRefused";
    }
}

async function post(path: string, body: object): Promise<unknown> {
    const res = await authedFetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(ANSWER_MS),
    });
    const answer = await readApiJson(res);
    if (res.ok) return answer;
    const refused = photoEditRefused.safeParse(answer);
    if (refused.success) throw new PhotoEditRefused(refused.data.code);
    throw new Error(`photo edit: HTTP ${res.status}`);
}

/** What the shop may still make, and how far this phone's clock runs ahead of the server's (many are minutes off). */
export async function loadPhotoEditOffer(): Promise<{ offer: PhotoEditOffer; phoneAhead: number }> {
    const res = await authedFetch(PATH);
    if (!res.ok) throw new Error(`photo edit offer: HTTP ${res.status}`);
    const offer = photoEditOffer.parse(await readApiJson(res));
    const serverTime = Date.parse(res.headers.get("date") ?? "");
    return { offer, phoneAhead: Number.isNaN(serverTime) ? 0 : Date.now() - serverTime };
}

/** Have a new photo made. `id` is made on the phone, so a try whose answer was lost is not made twice. */
export async function startPhotoEdit(edit: StartPhotoEditRequest): Promise<void> {
    await post(PATH, edit);
}

async function read<T>(path: string, shape: z.ZodType<T>): Promise<T> {
    const res = await authedFetch(path);
    if (!res.ok) throw new Error(`photo edit: HTTP ${res.status}`);
    return shape.parse(await readApiJson(res));
}

const kept = z.object({ feeIqd: z.number(), freeLeft: z.number(), packLeft: z.number() });
const storeBundles = z.object({ bundles: z.array(z.unknown()) });

/** Have photos of many products made. Says why for each one that was not started. */
export async function startManyPhotos(many: StartMany): Promise<PhotoEditRefusal[]> {
    return z.object({ refused: z.array(z.enum(PHOTO_EDIT_REFUSALS)) }).parse(await post(`${PATH}/many`, many)).refused;
}

/** Keep the look that every new photo of the shop gets. */
export async function saveShopLook(look: ShopLook): Promise<ShopLook> {
    return z.object({ shopLook }).parse(await post(`${PATH}/look`, look)).shopLook;
}

/** Put a new photo on its product. Says what it cost and how many free ones are left. */
export async function keepPhotoEdit(id: string): Promise<z.infer<typeof kept>> {
    return kept.parse(await post(`${PATH}/${id}`, { action: "keep" satisfies PhotoEditAction }));
}

/** Put the ticked photos of a set on their product together, and let the rest of it go. */
export async function keepPhotoSet(ids: readonly string[]): Promise<z.infer<typeof kept>> {
    return kept.parse(await post(`${PATH}/keep`, { ids }));
}

/** Buy a pack of photos from the wallet. Says how many are left with it. */
export async function buyPhotoPack(id: string, photos: number): Promise<number> {
    return z.object({ packLeft: z.number() }).parse(await post(`${PATH}/packs`, { id, photos })).packLeft;
}

/** Turn a new photo down, or bring the merchant's own one back. */
export async function undoPhotoEdit(id: string, action: Exclude<PhotoEditAction, "keep">): Promise<void> {
    await post(`${PATH}/${id}`, { action });
}

/** The store's offers, and the pictures being made for one. */
export const loadOfferPhotos = (): Promise<OfferPhotos> => read(`${PATH}/offers`, offerPhotos);

/** Have one photo made of an offer's products together. */
export async function startOfferPhoto(edit: StartOfferPhoto): Promise<void> {
    await post(`${PATH}/offers`, edit);
}

/** Put a picture on its offer in the store. Answers with the store's bundles as they are now, too. */
export async function keepOfferPhoto(keep: KeepOfferPhoto): Promise<z.infer<typeof kept> & z.infer<typeof storeBundles>> {
    return kept.extend(storeBundles.shape).parse(await post(`${PATH}/offers/keep`, keep));
}

/** Take the picture off an offer. */
export async function clearOfferPhoto(offerId: string): Promise<unknown[]> {
    return storeBundles.parse(await post(`${PATH}/offers/clear`, { offerId })).bundles;
}

/** The new main photos with what each sold. */
export const loadPhotoResults = (): Promise<PhotoResult[]> => read(`${PATH}/results`, photoResults);

/** Start or stop a fair test, or bring the photo before back. */
export async function decidePhotoResult(id: string, action: PhotoResultAction): Promise<void> {
    await post(`${PATH}/results`, { id, action });
}
