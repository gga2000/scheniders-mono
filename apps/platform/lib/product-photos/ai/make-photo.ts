import sharp from "sharp";
import { BACKGROUND_COLOR, type PhotoBackground, type PhotoFix } from "../edits";
import type { PhotoLook } from "../looks";
import { FIRST_SHOP_LOOK, shopStyle, type PhotoFeel, type ShopLook, type ShopStyle } from "../shop-look";
import { aiPhotoUrl, deleteAiPhotos, readPhoto, saveAiPhoto, type AiPhoto } from "./files";
import { finishPhoto, finishScene } from "./finish";
import { isOnPlain, lookPrompt, sampleImage } from "./look-prompt";
import { hasColorSample, photoPrompt } from "./prompt";
import { askForPhoto, PhotoRefusedError, type PhotoAi, type Picture } from "./provider";
import { finishTry, tellPhotosReady } from "./records";
import { reportStep, stepWorked } from "./report";

export interface PhotoJob extends AiPhoto {
    tenantId: string;
    /** The merchant's original, never a photo the AI made from it. */
    sourceUrl: string;
    /** A second photo of the merchant's, of another side. */
    sideUrl: string | null;
    background: PhotoBackground;
    /** What is drawn: with `auto` asked for, the place this shop chose (drawnAs). */
    look: PhotoLook;
    /** The merchant's own words for the place, with the look `words`. */
    words: string | null;
    /** The style that is this shop's own, with the look `auto`. */
    style: ShopStyle | null;
    /** How the shop likes the photos in a place taken. */
    feel: PhotoFeel;
    fix: PhotoFix | null;
    /** The other products of an offer, whose picture shows all of them together: a photo of each. */
    others?: readonly string[];
}

/**
 * `auto` is the shop's own place: its words, one scene for all its photos, or
 * one that suits the product in a style of its own. How the photo is taken is
 * the shop's choice in every place.
 */
export function drawnAs(look: PhotoLook, words: string | null, tenantId: string, chosen: ShopLook | null): Pick<PhotoJob, "look" | "words" | "style" | "feel"> {
    const { place, words: own, turn, feel } = chosen ?? FIRST_SHOP_LOOK;
    if (look !== "auto") return { look, words, style: null, feel };
    return { look: place, words: own, style: place === "auto" ? shopStyle(tenantId, turn) : null, feel };
}

/** The longest side of the photo the AI gets, as large as the largest it draws. */
const SENT_SIDE = 2048;
/** More than any photo a phone sends us; stops a small file that unpacks into something huge. */
const PHOTO_MAX_PIXELS = 100_000_000;

/**
 * Makes one photo, from the merchant's file to the finished one, and writes
 * down how it ended. It runs after the phone got its answer and never throws:
 * a failure is written on the try, where the phone reads it. A try that cannot
 * even be written down gives up by itself after ten minutes.
 */
export async function makePhoto(ai: PhotoAi, job: PhotoJob): Promise<void> {
    const url = aiPhotoUrl(job);
    try {
        await saveAiPhoto(job, await drawPhoto(ai, job));
        // Nobody waits for it any more, so the file is of no use.
        if (!(await finishTry(job.id, { photo: url }))) await deleteAiPhotos([url]);
        stepWorked("make");
    } catch (error) {
        const refused = error instanceof PhotoRefusedError;
        await writeDown(job.id, url, refused ? "refused" : "error");
        if (refused) console.warn(`[product-photos] ${error.message}`);
        else await reportStep("make", error, { id: job.id, tenantId: job.tenantId });
    }
    // After a failure too: it may be the last one that the others waited for.
    try {
        await tellPhotosReady(job.id);
        stepWorked("tell");
    } catch (error) {
        await reportStep("tell", error, { id: job.id });
    }
}

async function writeDown(id: string, url: string, failure: "refused" | "error"): Promise<void> {
    try {
        // A try that is not waiting any more has its photo: only our answer to that was lost, and the file stays.
        if (await finishTry(id, { failure })) await deleteAiPhotos([url]);
    } catch (error) {
        await reportStep("write-down", error, { id });
    }
}

async function drawPhoto(ai: PhotoAi, { sourceUrl, sideUrl, background, look, words, style, feel, fix, others = [], tenantId }: PhotoJob): Promise<Buffer> {
    const color = BACKGROUND_COLOR[background];
    // A clean photo keeps the angle of the merchant's own: another side would only confuse it.
    const sides = look === "clean" || !sideUrl ? [sourceUrl] : [sourceUrl, sideUrl];
    const pictures = await Promise.all([...sides, ...others].map(async (url) => toSend(await readPhoto(url))));
    const request = look === "clean" ? null : { look, words, style, feel, fix, background, hasSide: sides.length > 1, products: 1 + others.length };
    if (request ? sampleImage(request) : hasColorSample(background)) pictures.push(await colorSample(color));
    const drawn = await askForPhoto(ai, { prompt: request ? lookPrompt(request) : photoPrompt(background, fix), pictures, shop: tenantId });
    return isOnPlain(look) ? (await finishPhoto(drawn, color)).jpeg : finishScene(drawn);
}

/** The merchant's photo as it leaves us: upright, not too large, and without the place and time the phone wrote in it. */
async function toSend(photo: Uint8Array): Promise<Picture> {
    const bytes = await sharp(photo, { limitInputPixels: PHOTO_MAX_PIXELS })
        .rotate()
        .resize({ width: SENT_SIDE, height: SENT_SIDE, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 92 })
        .toBuffer();
    return { bytes, type: "image/jpeg" };
}

async function colorSample(color: string): Promise<Picture> {
    const bytes = await sharp({ create: { width: 512, height: 512, channels: 3, background: color } }).png().toBuffer();
    return { bytes, type: "image/png" };
}
