import { fitInside } from "./shrink";

/**
 * Whether a photo is good enough to work with, measured on the phone: no AI
 * and no cost (Ali, 25 Dec 2026: "how do we tell if it's blurry or dark").
 *   dark    even its brightest part is dim.
 *   blurry  even its sharpest part has soft edges. A plain wall behind a sharp
 *           bottle is soft too, so only the best parts of the photo count.
 * It only advises: the photo can always be used.
 */
export type PhotoFlaw = "dark" | "blurry";

/** Measured small: a phone does it in a few milliseconds, and the camera's grain is gone. */
const LOOKED_AT = 800;
const PARTS = 10;

export interface GreyPicture {
    width: number;
    height: number;
    /** One brightness for each pixel, 0 to 255. */
    light: Float32Array;
}

/** `share` of the values are below the answer. */
function levelOf(values: number[], share: number): number {
    const sorted = values.sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
}

/** How bright the bright parts are, and how sudden the edges in the sharpest parts are against their own contrast. */
export function measure({ width, height, light }: GreyPicture): { bright: number; sharp: number } {
    const brightness: number[] = [];
    const sharpness: number[] = [];
    const w = Math.floor(width / PARTS);
    const h = Math.floor(height / PARTS);
    for (let row = 0; row < PARTS; row += 1) {
        for (let column = 0; column < PARTS; column += 1) {
            let sum = 0;
            let squares = 0;
            let steepest = 0;
            for (let y = row * h + 1; y < (row + 1) * h - 1; y += 1) {
                for (let x = column * w + 1; x < (column + 1) * w - 1; x += 1) {
                    const at = y * width + x;
                    const here = light[at];
                    sum += here;
                    squares += here * here;
                    steepest = Math.max(steepest, Math.abs(light[at + 1] - light[at - 1]), Math.abs(light[at + width] - light[at - width]));
                }
            }
            const count = Math.max(1, (w - 2) * (h - 2));
            const mean = sum / count;
            brightness.push(mean);
            const contrast = Math.sqrt(Math.max(0, squares / count - mean * mean));
            // A part with nothing in it says nothing about the focus.
            if (contrast > 6) sharpness.push(steepest / 2 / contrast);
        }
    }
    return { bright: levelOf(brightness, 0.9), sharp: sharpness.length > 0 ? levelOf(sharpness, 0.9) : 0 };
}

/** Tried on 42 photos (25 Dec 2026): the dimmest good one had 83, one at a third of its light 76 at most. */
const DARK_BELOW = 80;
/** The softest good one had 1.8; out of focus so far that a label's words run together, half were below 1.1. */
const BLURRY_BELOW = 1.1;

/** Null for a good photo, and for one with nothing in it to judge by. */
export function flawOf(picture: GreyPicture): PhotoFlaw | null {
    const { bright, sharp } = measure(picture);
    if (bright < DARK_BELOW) return "dark";
    return sharp > 0 && sharp < BLURRY_BELOW ? "blurry" : null;
}

/** What is wrong with a photo. A phone that cannot open it here says nothing is. */
export async function checkPhoto(photo: Blob): Promise<PhotoFlaw | null> {
    try {
        const picture = await createImageBitmap(photo);
        const { width, height } = fitInside(picture, LOOKED_AT);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const pen = canvas.getContext("2d", { willReadFrequently: true });
        pen?.drawImage(picture, 0, 0, width, height);
        picture.close();
        if (!pen) return null;
        const { data } = pen.getImageData(0, 0, width, height);
        const light = new Float32Array(width * height);
        for (let i = 0; i < light.length; i += 1) light[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
        return flawOf({ width, height, light });
    } catch (error) {
        // Only advice is lost, never the photo.
        console.warn("[product-photos] photo not checked", error);
        return null;
    }
}

/** The same for a photo that is on a product already. */
export async function checkPhotoAt(url: string): Promise<PhotoFlaw | null> {
    const answer = await fetch(url);
    return answer.ok ? checkPhoto(await answer.blob()) : null;
}
