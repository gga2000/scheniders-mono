import sharp from "sharp";
import { between, readBackdrop, type Backdrop, type Box, type Pixels } from "./backdrop";

/**
 * Turns what the AI drew into the shop photo: the background becomes exactly the
 * colour the merchant picked, the same in every photo of the shop, and the product
 * stands in the middle at the same size. The product itself stays as drawn.
 */

/** Longest side of the finished photo. A smaller picture is never blown up. */
export const FINISHED_SIDE = 1600;
/** The product's longest side, as a share of the photo's side. */
export const PRODUCT_SHARE = 0.78;
export const FINISHED_MAX_BYTES = 350_000;
/** A place is full of detail, which a plain background is not. */
export const SCENE_MAX_BYTES = 600_000;

/** The picture is studied at this size and the result applied to the full one. */
const STUDY_SIDE = 512;
/** Outer part of the photo where a shadow fades out, so the border is the exact colour all round. */
const FADE_SHARE = 0.09;

type Rgb = readonly [number, number, number];

export interface FinishedPhoto {
    jpeg: Buffer;
    width: number;
    height: number;
    /** False when the background was not one plain colour: the picture was only made smaller. */
    levelled: boolean;
}

export async function finishPhoto(picture: Buffer, color: string): Promise<FinishedPhoto> {
    const { data, info } = await sharp(picture, { limitInputPixels: 40_000_000 })
        .rotate()
        .flatten({ background: color })
        .toColourspace("srgb")
        .raw()
        .toBuffer({ resolveWithObject: true });
    const full: Pixels = { data, width: info.width, height: info.height };
    const study = await shrunk(full, wholeOf(full), STUDY_SIDE, "linear");
    const asked = rgb(color);

    const backdrop = readBackdrop(study);
    if (!backdrop || !isNear(backdrop, asked)) {
        const photo = await shrunk(full, wholeOf(full), FINISHED_SIDE, "lanczos3");
        return { jpeg: await toJpeg(photo), width: photo.width, height: photo.height, levelled: false };
    }

    const frame = backdrop.product ? frameFor(full, study, backdrop.product) : wholeOf(full);
    const seen: Box = {
        left: Math.max(0, frame.left),
        top: Math.max(0, frame.top),
        right: Math.min(full.width, frame.right),
        bottom: Math.min(full.height, frame.bottom),
    };
    const width = Math.min(FINISHED_SIDE, frame.right - frame.left);
    const zoom = width / (frame.right - frame.left);
    const height = Math.round((frame.bottom - frame.top) * zoom);
    const part = await shrunk(full, seen, Math.round(Math.max(seen.right - seen.left, seen.bottom - seen.top) * zoom), "lanczos3");
    const photo: Pixels = { data: new Uint8Array(width * height * 3), width, height };
    for (let k = 0; k < photo.data.length; k++) photo.data[k] = asked[k % 3];
    level({
        part,
        photo,
        left: Math.min(width - part.width, Math.round((seen.left - frame.left) * zoom)),
        top: Math.min(height - part.height, Math.round((seen.top - frame.top) * zoom)),
        study,
        // From a pixel of the part to a pixel of the study.
        toStudyX: (x) => ((x + 0.5) / part.width * (seen.right - seen.left) + seen.left) * study.width / full.width - 0.5,
        toStudyY: (y) => ((y + 0.5) / part.height * (seen.bottom - seen.top) + seen.top) * study.height / full.height - 0.5,
        backdrop,
        asked,
    });
    return { jpeg: await toJpeg(photo), width, height, levelled: true };
}

/** A photo in a place, or from close by, stays as the AI drew it: only made smaller. */
export async function finishScene(picture: Buffer): Promise<Buffer> {
    const { data, info } = await sharp(picture, { limitInputPixels: 40_000_000 })
        .rotate()
        .flatten({ background: "#ffffff" })
        .toColourspace("srgb")
        .raw()
        .toBuffer({ resolveWithObject: true });
    const full: Pixels = { data, width: info.width, height: info.height };
    return toJpeg(await shrunk(full, wholeOf(full), FINISHED_SIDE, "lanczos3"), SCENE_MAX_BYTES);
}

/**
 * A square with the product in the middle at its share of the side. A product
 * that runs out of the picture (a jacket on a person) keeps the AI's framing: its
 * cut side must stay at the border.
 */
function frameFor(full: Pixels, study: Pixels, product: Box): Box {
    const margin = Math.round(study.width * 0.01);
    if (product.left <= margin || product.top <= margin || product.right >= study.width - margin || product.bottom >= study.height - margin) {
        return wholeOf(full);
    }
    const sx = full.width / study.width;
    const sy = full.height / study.height;
    const side = Math.round(Math.max((product.right - product.left) * sx, (product.bottom - product.top) * sy) / PRODUCT_SHARE);
    const left = Math.round(((product.left + product.right) * sx - side) / 2);
    const top = Math.round(((product.top + product.bottom) * sy - side) / 2);
    return { left, top, right: left + side, bottom: top + side };
}

interface Levelling {
    part: Pixels;
    photo: Pixels;
    left: number;
    top: number;
    study: Pixels;
    toStudyX: (x: number) => number;
    toStudyY: (y: number) => number;
    backdrop: Backdrop;
    asked: Rgb;
}

/**
 * Lays the part of the picture on the photo and gives its background the asked
 * colour. A background pixel is its light times a shadow, so the same shadow is
 * put on the asked colour. Small unevenness is dropped altogether.
 */
function level({ part, photo, left, top, study, toStudyX, toStudyY, backdrop, asked }: Levelling): void {
    const { light, shows, plain, white } = backdrop;
    const out = new Uint8ClampedArray(photo.data.buffer, photo.data.byteOffset, photo.data.length);
    const columns = Array.from({ length: part.width }, (_, x) => between(toStudyX(x), study.width));
    const at = Uint32Array.from(columns, (c) => c.first);
    const share = Float32Array.from(columns, (c) => c.share);
    /** The study's row at the height of this one: three colours of light and the two masks. */
    const row = new Float32Array((study.width + 1) * 5);
    const side = Math.min(photo.width, photo.height);

    for (let y = 0; y < part.height; y++) {
        const { first, share: down } = between(toStudyY(y), study.height);
        const upper = first * study.width;
        const lower = Math.min(study.height - 1, first + 1) * study.width;
        for (let x = 0; x <= study.width; x++) {
            const col = Math.min(study.width - 1, x);
            for (let c = 0; c < 3; c++) {
                row[x * 5 + c] = light[(upper + col) * 3 + c] * (1 - down) + light[(lower + col) * 3 + c] * down;
            }
            row[x * 5 + 3] = shows[upper + col] * (1 - down) + shows[lower + col] * down;
            row[x * 5 + 4] = plain[upper + col] * (1 - down) + plain[lower + col] * down;
        }
        const rowEdge = Math.min(top + y, photo.height - 1 - top - y);
        for (let x = 0; x < part.width; x++) {
            const k = (y * part.width + x) * 3;
            const o = ((top + y) * photo.width + left + x) * 3;
            const s = at[x] * 5;
            const t = share[x];
            const shown = row[s + 3] * (1 - t) + row[s + 8] * t;
            if (shown < 0.004) {
                out[o] = part.data[k];
                out[o + 1] = part.data[k + 1];
                out[o + 2] = part.data[k + 2];
                continue;
            }
            const r = part.data[k] / (row[s] * (1 - t) + row[s + 5] * t);
            const g = part.data[k + 1] / (row[s + 1] * (1 - t) + row[s + 6] * t);
            const b = part.data[k + 2] / (row[s + 2] * (1 - t) + row[s + 7] * t);
            const m = (r + g + b) / 3;
            const lean = (Math.max(r, g, b) - Math.min(r, g, b)) / (2 * Math.max(m, 0.05));
            const allowed = r >= b ? 0.03 + 0.6 * Math.max(0, 1 - m) : 0.03;
            const inside = ramp(0, FADE_SHARE, Math.min(rowEdge, left + x, photo.width - 1 - left - x) / side);

            // How much of this pixel is background: not brighter, not a colour of its own.
            let background = shown * (1 - ramp(1.02, 1.07, m)) * (1 - ramp(allowed, 2 * allowed + 0.02, lean));
            // The shade on a white product looks like a shadow on white: leave what is clearly darker.
            if (white) background *= 1 - inside * (1 - ramp(0.85, 1, m));
            // Plain background becomes the asked colour and nothing else.
            const even = (row[s + 4] * (1 - t) + row[s + 9] * t) * (1 - ramp(0.01, 0.03, Math.max(Math.abs(m - 1), lean)));
            const shade = inside * (1 - even);
            out[o] = part.data[k] + background * (asked[0] * (1 + (r - 1) * shade) - part.data[k]);
            out[o + 1] = part.data[k + 1] + background * (asked[1] * (1 + (g - 1) * shade) - part.data[k + 1]);
            out[o + 2] = part.data[k + 2] + background * (asked[2] * (1 + (b - 1) * shade) - part.data[k + 2]);
        }
    }
}

/** 0 up to `from`, 1 from `to`, and a soft step between. */
function ramp(from: number, to: number, value: number): number {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
}

/** The AI drew the asked colour, or one near enough to be turned into it. */
function isNear({ light }: Backdrop, asked: Rgb): boolean {
    const sum = [0, 0, 0];
    for (let k = 0; k < light.length; k++) sum[k % 3] += light[k];
    return asked.every((value, c) => {
        const ratio = value / (sum[c] / (light.length / 3));
        return ratio > 0.65 && ratio < 1.6;
    });
}

function wholeOf(picture: Pixels): Box {
    return { left: 0, top: 0, right: picture.width, bottom: picture.height };
}

/** A part of the picture with its longest side at most `side`, never larger than it is. */
async function shrunk(picture: Pixels, part: Box, side: number, kernel: "linear" | "lanczos3"): Promise<Pixels> {
    const { data, info } = await sharp(picture.data, { raw: { width: picture.width, height: picture.height, channels: 3 } })
        .extract({ left: part.left, top: part.top, width: part.right - part.left, height: part.bottom - part.top })
        .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true, kernel })
        .raw()
        .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
}

/** As good as fits. A photo on a plain background rarely needs the second try; only a very busy pattern needs the last. */
async function toJpeg(photo: Pixels, most = FINISHED_MAX_BYTES): Promise<Buffer> {
    const encode = (quality: number) => sharp(photo.data, { raw: { width: photo.width, height: photo.height, channels: 3 } })
        .jpeg({ quality, progressive: true, chromaSubsampling: quality > 80 ? "4:4:4" : "4:2:0" })
        .toBuffer();
    let jpeg = await encode(88);
    for (const quality of [82, 74, 64, 52]) {
        if (jpeg.length <= most) break;
        jpeg = await encode(quality);
    }
    return jpeg;
}

function rgb(color: string): Rgb {
    const value = Number.parseInt(color.slice(1), 16);
    return [value >> 16, (value >> 8) & 255, value & 255];
}
