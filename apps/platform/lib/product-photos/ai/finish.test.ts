// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { FINISHED_MAX_BYTES, FINISHED_SIDE, PRODUCT_SHARE, finishPhoto, type FinishedPhoto } from "./finish";

const STUDIO = "#ece6da";
const WHITE = "#ffffff";

/** A picture as the AI might draw it, on a canvas of 100 by 100: `defs` and shapes in SVG. */
function drawn(shapes: string, { side = 1000, defs = "", width = side, height = side }: { side?: number; defs?: string; width?: number; height?: number } = {}): Promise<Buffer> {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 100 100" preserveAspectRatio="none"><defs>${defs}</defs>${shapes}</svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Asked for #ece6da, drawn darker and uneven: much lighter at the top left than at the bottom right. */
const UNEVEN = `<linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe9dc"/><stop offset="1" stop-color="#cec6b7"/></linearGradient>`;
const WALL = `<rect width="100" height="100" fill="url(#wall)"/>`;

/** Reads the finished photo: the colour at a place in percent, and where the product stands. */
async function look({ jpeg }: FinishedPhoto) {
    const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
    const colour = (x: number, y: number) => {
        const k = (Math.round((y / 100) * (info.height - 1)) * info.width + Math.round((x / 100) * (info.width - 1))) * 3;
        return [data[k], data[k + 1], data[k + 2]];
    };
    /** The box, in percent, of everything far from the background's colour. */
    const product = () => {
        const [r, g, b] = colour(1, 1);
        const box = { left: 100, top: 100, right: 0, bottom: 0 };
        for (let k = 0, i = 0; k < data.length; k += 3, i++) {
            if (Math.abs(data[k] - r) + Math.abs(data[k + 1] - g) + Math.abs(data[k + 2] - b) < 120) continue;
            const x = ((i % info.width) / info.width) * 100;
            const y = (Math.floor(i / info.width) / info.height) * 100;
            box.left = Math.min(box.left, x);
            box.right = Math.max(box.right, x);
            box.top = Math.min(box.top, y);
            box.bottom = Math.max(box.bottom, y);
        }
        return box;
    };
    return { colour, product };
}

const near = (got: number[], wanted: number[], by: number) =>
    got.forEach((value, c) => expect(Math.abs(value - wanted[c]), `${got} is not ${wanted}`).toBeLessThanOrEqual(by));

describe("finishPhoto", () => {
    it("gives an uneven background exactly the asked colour and leaves the product's own colours", async () => {
        const photo = await finishPhoto(await drawn(`${WALL}<rect x="30" y="20" width="30" height="55" fill="#1f5c8a"/>`, { defs: UNEVEN }), STUDIO);
        const { colour } = await look(photo);
        expect(photo.levelled).toBe(true);
        for (const [x, y] of [[0, 0], [100, 0], [0, 100], [100, 100], [50, 3], [3, 50], [97, 50], [15, 30]]) near(colour(x, y), [236, 230, 218], 1);
        near(colour(50, 50), [31, 92, 138], 3);
        // Five pixels from its right edge, where the background was the darkest.
        near(colour(70.6, 80), [31, 92, 138], 5);
    });

    it("evens out what no smooth light explains: a floor of another shade, a warm patch on it", async () => {
        const patch = `<radialGradient id="patch"><stop offset="0" stop-color="#ecd6cb"/><stop offset="1" stop-color="#ecd6cb" stop-opacity="0"/></radialGradient>`;
        const floor = `${WALL}<rect y="70" width="100" height="30" fill="#ffffff" opacity=".12"/><circle cx="24" cy="84" r="14" fill="url(#patch)"/><rect x="38" y="15" width="24" height="70" fill="#1f5c8a"/>`;
        const photo = await finishPhoto(await drawn(floor, { defs: UNEVEN + patch }), STUDIO);
        const { colour } = await look(photo);
        expect(photo.levelled).toBe(true);
        for (const [x, y] of [[24, 60], [24, 80], [24, 88], [76, 60], [76, 88]]) near(colour(x, y), [236, 230, 218], 2);
    });

    it("puts the product in the middle, its longest side always the same share of a square", async () => {
        const tall = await look(await finishPhoto(await drawn(`${WALL}<rect x="8" y="30" width="15" height="30" fill="#222"/>`, { defs: UNEVEN }), STUDIO));
        const wide = await look(await finishPhoto(await drawn(`${WALL}<rect x="5" y="70" width="80" height="20" fill="#a33"/>`, { defs: UNEVEN }), STUDIO));
        for (const box of [tall.product(), wide.product()]) {
            near([Math.max(box.right - box.left, box.bottom - box.top)], [PRODUCT_SHARE * 100], 1.5);
            near([(box.left + box.right) / 2, (box.top + box.bottom) / 2], [50, 50], 1);
        }
    });

    it("keeps a soft shadow, in the background's own colour, and fades it out before the border", async () => {
        const soft = `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>`;
        const picture = await drawn(
            `${WALL}<ellipse cx="50" cy="74" rx="32" ry="5" fill="#8d8471" filter="url(#soft)"/><rect x="38" y="25" width="24" height="50" fill="#7a1d1d"/>`,
            { defs: UNEVEN + soft },
        );
        const { colour } = await look(await finishPhoto(picture, STUDIO));
        const shadow = colour(27, 87);
        expect(shadow[0]).toBeLessThan(225);
        expect(shadow[0]).toBeGreaterThan(shadow[2]);
        near(colour(1, 87), [236, 230, 218], 1);
    });

    it("leaves a white product on a white background as it was drawn", async () => {
        const shirt = `<rect width="100" height="100" fill="#fdfdfd"/><rect x="25" y="20" width="50" height="60" fill="#f0f0f3"/><rect x="25" y="55" width="50" height="4" fill="#e4e4ea"/>`;
        const { colour } = await look(await finishPhoto(await drawn(shirt), WHITE));
        near(colour(50, 40), [240, 240, 243], 1);
        near(colour(50, 58), [228, 228, 234], 2);
        near(colour(4, 50), [255, 255, 255], 0);
    });

    it("does not lighten a white product whose shade begins without an edge", async () => {
        const round = `<linearGradient id="round"><stop offset="0" stop-color="#f4f4f4"/><stop offset="1" stop-color="#a0a0a4"/></linearGradient>`;
        const cup = `<rect width="100" height="100" fill="#f4f4f4"/><rect x="25" y="20" width="50" height="60" fill="url(#round)"/>`;
        const { colour } = await look(await finishPhoto(await drawn(cup, { defs: round }), WHITE));
        const across = Array.from({ length: 101 }, (_, x) => colour(x, 50)[0]);
        near([Math.min(...across), across[4]], [160, 255], 3);
    });

    it("levels the background inside a handle too", async () => {
        const bag = `${WALL}<circle cx="50" cy="40" r="18" fill="none" stroke="#6b2a17" stroke-width="5"/><rect x="25" y="52" width="50" height="32" fill="#6b2a17"/>`;
        const { colour } = await look(await finishPhoto(await drawn(bag, { defs: UNEVEN }), STUDIO));
        near(colour(50, 30), [236, 230, 218], 1);
    });

    it.each([
        ["left", { left: 0, top: 30, right: 55, bottom: 60 }],
        ["top", { left: 30, top: 0, right: 60, bottom: 55 }],
        ["right", { left: 45, top: 30, right: 100, bottom: 60 }],
        ["bottom", { left: 30, top: 45, right: 60, bottom: 100 }],
    ])("keeps the framing of a product that runs out of the picture at the %s", async (_, { left, top, right, bottom }) => {
        const worn = `${WALL}<rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" fill="#31493c"/>`;
        const box = (await look(await finishPhoto(await drawn(worn, { defs: UNEVEN }), STUDIO))).product();
        near([box.left, box.top, box.right, box.bottom], [left, top, right, bottom], 1);
    });

    it("only shrinks a picture whose background is not one plain colour, or not near the asked one", async () => {
        const table = `<rect width="100" height="60" fill="#c9d3da"/><rect y="60" width="100" height="40" fill="#8a5a33"/><rect x="40" y="35" width="20" height="40" fill="#222"/>`;
        const photo = await finishPhoto(await drawn(table, { width: 2400, height: 1800 }), STUDIO);
        expect(photo).toMatchObject({ levelled: false, width: FINISHED_SIDE, height: FINISHED_SIDE * 0.75 });
        near((await look(photo)).colour(5, 5), [201, 211, 218], 2);

        const night = await finishPhoto(await drawn(`<rect width="100" height="100" fill="#20242b"/><circle cx="50" cy="50" r="20" fill="#eee"/>`), STUDIO);
        expect(night.levelled).toBe(false);
        const tiny = await finishPhoto(await drawn(WALL, { side: 8, defs: UNEVEN }), STUDIO);
        expect(tiny).toMatchObject({ levelled: false, width: 8 });
    });

    it("gives a square of at most 1600 px, never blows a small one up, and stays small", async () => {
        const dot = `${WALL}<rect x="12" y="12" width="76" height="76" fill="#1f5c8a"/>`;
        const big = await finishPhoto(await drawn(dot, { side: 2048, defs: UNEVEN }), STUDIO);
        expect(big).toMatchObject({ width: FINISHED_SIDE, height: FINISHED_SIDE });
        const small = await finishPhoto(await drawn(dot, { side: 500, defs: UNEVEN }), STUDIO);
        expect(small.width).toBe(small.height);
        expect(small.width).toBeLessThanOrEqual(500);

        // Woven straw: a pattern JPEG cannot make small at its best quality.
        const straw = Array.from({ length: 2400 }, (_, i) => `<path d="M${15 + (i % 60) * 1.17} ${15 + Math.floor(i / 60) * 1.75}l1 1.6" stroke="hsl(${(i * 37) % 60},${40 + (i % 50)}%,${20 + ((i * 7) % 60)}%)" stroke-width=".5"/>`).join("");
        const basket = await finishPhoto(await drawn(`${WALL}${straw}`, { side: 2048, defs: UNEVEN }), STUDIO);
        expect(basket.jpeg.length).toBeLessThanOrEqual(FINISHED_MAX_BYTES);
        const meta = await sharp(basket.jpeg).metadata();
        expect(meta).toMatchObject({ format: "jpeg", space: "srgb", channels: 3 });
        expect(meta.exif).toBeUndefined();
    });
});
