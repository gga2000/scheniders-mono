import { readCapped } from "@scheniders/shared/public-fetch";
import { fetchWithTimeout } from "@scheniders/shared/supabase-fetch";
import { env } from "@/lib/env";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";
import { reportStep } from "./report";

/**
 * The photos' files. All product photos lie in one public bucket, in a folder
 * for each product. A photo the AI made is called ai-<try>.jpg there, so it
 * never takes the place of a merchant's file and is never mistaken for one.
 */
const BUCKET = "product-images";
const OUR_PHOTOS = new URL(`/storage/v1/object/public/${BUCKET}/`, env.NEXT_PUBLIC_SUPABASE_URL).href;
const AI_PHOTO = /\/product-images\/(gallery\/[0-9a-f-]{36}\/ai-[0-9a-f-]{36}\.jpg)$/;

/** Well above what the bucket takes (5 MB): past it, the answer is not one of our photos. */
const PHOTO_MAX_BYTES = 20_000_000;
const PHOTO_ANSWER_MS = 30_000;

/** The try a photo is made for: it names the file. */
export interface AiPhoto {
    id: string;
    productId: string;
}

const files = () => createTypedSupabaseServiceClient().storage.from(BUCKET);
const pathOf = ({ id, productId }: AiPhoto) => `gallery/${productId}/ai-${id}.jpg`;

export function aiPhotoUrl(photo: AiPhoto): string {
    return files().getPublicUrl(pathOf(photo)).data.publicUrl;
}

/** Whether a product photo lies in our own bucket. An address is any text a shop saved, so it is read as a browser would, ".." and all. */
export function isOurPhoto(url: string): boolean {
    return URL.canParse(url) && new URL(url).href.startsWith(OUR_PHOTOS);
}

/** Reads a photo the way any visitor of the shop does, without our key: a crafted address opens nothing that is not public. */
export async function readPhoto(url: string): Promise<Uint8Array> {
    if (!isOurPhoto(url)) throw new Error("the photo is not in our own bucket");
    const res = await fetchWithTimeout(url, { redirect: "error" }, PHOTO_ANSWER_MS);
    if (!res.ok) throw new Error(`the photo's file answered HTTP ${res.status}`);
    const bytes = await readCapped(res, PHOTO_MAX_BYTES, "refuse");
    if (bytes === null || bytes === "too_big") throw new Error(`the photo's file ${bytes ? "is too big" : "stopped halfway"}`);
    return bytes;
}

export async function saveAiPhoto(photo: AiPhoto, jpeg: Buffer): Promise<void> {
    const { error } = await files().upload(pathOf(photo), jpeg, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
    if (error) throw new Error(`the new photo was not saved: ${error.message}`);
}

/**
 * Deletes photos the AI made; any other file in the list is left where it is.
 * One that cannot be deleted only takes up room, so that stops nothing.
 */
export async function deleteAiPhotos(urls: readonly string[]): Promise<void> {
    const paths = urls.flatMap((url) => AI_PHOTO.exec(url)?.[1] ?? []);
    if (paths.length === 0) return;
    const { error } = await files().remove(paths);
    if (error) await reportStep("delete", new Error(`new photos were not deleted: ${error.message}`), { paths });
}
