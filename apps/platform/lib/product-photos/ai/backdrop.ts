/**
 * Reads the background of an AI product photo: how the light falls on it, which
 * pixels show it (its soft shadow included) and where the product stands.
 *
 * The AI is asked for one flat colour and gives nearly that: a few steps off,
 * darker in a corner, a little lighter where the floor begins. The light is read
 * from the border, where there is no product, as a smooth surface, and then
 * corrected area by area. Pixels are compared to it by brightness and tint, and
 * the background is what can be reached from the border without crossing an edge.
 * Pure numbers, no I/O: finish.ts does the picture work.
 */

/** Three bytes a pixel (red, green, blue), row by row. */
export interface Pixels {
    data: Uint8Array;
    width: number;
    height: number;
}

export interface Box {
    left: number;
    top: number;
    /** First column and row after the box. */
    right: number;
    bottom: number;
}

export interface Backdrop {
    /** Colour of the background at each pixel, also behind the product. */
    light: Float32Array;
    /** For each pixel, 1 where the background or its shadow shows, 0 on the product. */
    shows: Float32Array;
    /** For each pixel, 1 where the plain background reaches from the border, no shadow between. */
    plain: Float32Array;
    /** The background is (nearly) white. */
    white: boolean;
    /** Null when nothing stands out from the background. */
    product: Box | null;
}

const UNSEEN = 0;
const PLAIN = 1;
const SHADOW = 2;
const HOLE = 3;

/** Side of the areas the light is corrected in, in pixels. */
const AREA = 16;
/**
 * How much of the border must be one plain background. What the AI draws has 90%
 * and more; a person cut off by the border still leaves about this much.
 */
const PLAIN_BORDER = 0.75;
/** A row or column with less product than this share of it is dust or a line of shadow. */
const SPECK = 0.015;

export function readBackdrop({ data, width: w, height: h }: Pixels): Backdrop | null {
    const n = w * h;
    const light = new Float32Array(n * 3);
    /** Brightness against the background: 1 is the background, 0.7 a shadow on it. */
    const level = new Float32Array(n);
    /** How far a pixel's colour leans away from the background's: above 0 warmer, below 0 cooler. */
    const tint = new Float32Array(n);
    const kind = new Uint8Array(n);
    const queue = new Int32Array(n);
    const rim = Math.round(Math.min(w, h) * 0.05);
    const onRim = (x: number, y: number) => x < rim || y < rim || x >= w - rim || y >= h - rim;

    const compare = () => {
        for (let i = 0, k = 0; i < n; i++, k += 3) {
            const r = data[k] / light[k];
            const g = data[k + 1] / light[k + 1];
            const b = data[k + 2] / light[k + 2];
            const mean = (r + g + b) / 3;
            level[i] = mean;
            const lean = (Math.max(r, g, b) - Math.min(r, g, b)) / (2 * Math.max(mean, 0.05));
            tint[i] = r >= b ? lean : -lean;
        }
    };

    /** Lays a smooth surface (1, x, y, xx, xy, yy) through the pixels `uses` picks. */
    const fitLight = (uses: (i: number, x: number, y: number) => boolean): void => {
        const matrix = Array.from({ length: 6 }, () => new Float64Array(9));
        const t = new Float64Array(6);
        let used = 0;
        for (let y = 0; y < h; y += 2) {
            const v = (2 * y) / (h - 1) - 1;
            for (let x = 0; x < w; x += 2) {
                const i = y * w + x;
                if (!uses(i, x, y)) continue;
                used++;
                const u = (2 * x) / (w - 1) - 1;
                t[0] = 1; t[1] = u; t[2] = v; t[3] = u * u; t[4] = u * v; t[5] = v * v;
                for (let a = 0; a < 6; a++) {
                    const row = matrix[a];
                    for (let b = 0; b < 6; b++) row[b] += t[a] * t[b];
                    for (let c = 0; c < 3; c++) row[6 + c] += t[a] * data[i * 3 + c];
                }
            }
        }
        const surface = used > 300 ? solve(matrix) : null;
        if (!surface) return;
        for (let y = 0, k = 0; y < h; y++) {
            const v = (2 * y) / (h - 1) - 1;
            for (let x = 0; x < w; x++) {
                const u = (2 * x) / (w - 1) - 1;
                for (let c = 0; c < 3; c++, k++) {
                    const value = surface[0][c] + surface[1][c] * u + surface[2][c] * v
                        + surface[3][c] * u * u + surface[4][c] * u * v + surface[5][c] * v * v;
                    light[k] = Math.min(255, Math.max(8, value));
                }
            }
        }
        compare();
    };

    /**
     * From the border inwards over plain pixels. With `step`, from there on over
     * darker (or slightly lighter) ones as long as they change slowly: a shadow
     * does, the edge of a product does not. A shadow gets warmer as it gets darker;
     * a white product in the shade is cooler than a warm background.
     */
    const spread = (near: number, step: number): void => {
        kind.fill(UNSEEN);
        let tail = 0;
        const take = (i: number, as: number) => { kind[i] = as; queue[tail++] = i; };
        const plain = (i: number) => {
            if (kind[i] === UNSEEN && Math.abs(level[i] - 1) <= near && Math.abs(tint[i]) <= 0.03) take(i, PLAIN);
        };
        const shadow = (i: number, from: number) => {
            const m = level[i];
            if (kind[i] === UNSEEN && Math.abs(m - level[from]) <= step && m > 0.3 && m < 1.12
                && tint[i] >= -0.03 && tint[i] <= 0.03 + 0.6 * Math.max(0, 1 - m)) take(i, SHADOW);
        };
        const walk = (reach: (i: number, from: number) => void) => {
            for (let head = 0; head < tail; head++) {
                const i = queue[head];
                const x = i % w;
                if (x > 0) reach(i - 1, i);
                if (x < w - 1) reach(i + 1, i);
                if (i >= w) reach(i - w, i);
                if (i < n - w) reach(i + w, i);
            }
        };
        for (let x = 0; x < w; x++) { plain(x); plain(n - w + x); }
        for (let y = 0; y < h; y++) { plain(y * w); plain(y * w + w - 1); }
        walk(plain);
        if (step > 0) walk(shadow);
    };

    /** What a smooth surface cannot follow (a floor, a soft spot, light a box throws back), area by area. */
    const correctLight = (near: number): void => {
        spread(near, 0);
        const across = Math.ceil(w / AREA);
        const down = Math.ceil(h / AREA);
        /** For each area how many pixels show the background, and for each colour the sum of picture / light. */
        const seen = new Float64Array(across * down);
        const sums = new Float64Array(across * down * 3);
        for (let y = 0, i = 0; y < h; y++) {
            const row = Math.floor(y / AREA) * across;
            for (let x = 0; x < w; x++, i++) {
                if (kind[i] !== PLAIN) continue;
                const a = row + Math.floor(x / AREA);
                seen[a]++;
                for (let c = 0; c < 3; c++) sums[a * 3 + c] += data[i * 3 + c] / light[i * 3 + c];
            }
        }
        const factor = new Float32Array(across * down * 3).fill(1);
        for (let ay = 0; ay < down; ay++) {
            for (let ax = 0; ax < across; ax++) {
                // With its neighbours; further out while there is too little to go by (behind the product).
                for (let r = 1, count = 0; r <= 8 && count < 2 * AREA * AREA; r++) {
                    const total = [0, 0, 0];
                    count = 0;
                    for (let y = Math.max(0, ay - r); y <= Math.min(down - 1, ay + r); y++) {
                        for (let x = Math.max(0, ax - r); x <= Math.min(across - 1, ax + r); x++) {
                            const a = y * across + x;
                            count += seen[a];
                            for (let c = 0; c < 3; c++) total[c] += sums[a * 3 + c];
                        }
                    }
                    if (count > 0) factor.set(total.map((sum) => sum / count), (ay * across + ax) * 3);
                }
            }
        }
        for (let y = 0, k = 0; y < h; y++) {
            const { first: y0, share: ty } = between((y + 0.5) / AREA - 0.5, down);
            const upper = y0 * across;
            const lower = Math.min(down - 1, y0 + 1) * across;
            for (let x = 0; x < w; x++) {
                const { first: x0, share: tx } = between((x + 0.5) / AREA - 0.5, across);
                const x1 = Math.min(across - 1, x0 + 1);
                for (let c = 0; c < 3; c++, k++) {
                    light[k] *= (factor[(upper + x0) * 3 + c] * (1 - tx) + factor[(upper + x1) * 3 + c] * tx) * (1 - ty)
                        + (factor[(lower + x0) * 3 + c] * (1 - tx) + factor[(lower + x1) * 3 + c] * tx) * ty;
                }
            }
        }
        compare();
    };

    // The border alone first, each time leaving out more of what is not background.
    const start = rimColour(data, w, h, onRim);
    for (let k = 0; k < light.length; k++) light[k] = start[k % 3];
    compare();
    for (const near of [0.2, 0.08, 0.05, 0.04]) {
        fitLight((i, x, y) => onRim(x, y) && Math.abs(level[i] - 1) < near && Math.abs(tint[i]) < Math.max(0.02, near / 2));
    }
    let rimPixels = 0;
    let plainPixels = 0;
    let off = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (!onRim(x, y)) continue;
            rimPixels++;
            const i = y * w + x;
            if (Math.abs(level[i] - 1) > 0.05 || Math.abs(tint[i]) > 0.03) continue;
            plainPixels++;
            off += (level[i] - 1) ** 2;
        }
    }
    if (plainPixels < Math.max(1, rimPixels * PLAIN_BORDER)) return null;

    // Then inwards. The more even the border, the less may pass for background: on
    // a clean white one the edge of a white product is only a few steps darker.
    const near = Math.min(0.05, Math.max(0.01, 6 * Math.sqrt(off / plainPixels)));
    for (const share of [1, 0.7]) {
        spread(near * share, 0);
        fitLight((i) => kind[i] === PLAIN);
    }
    for (const share of [1, 0.7, 0.5]) correctLight(near * share);

    const white = start.every((value) => value >= 240);
    spread(0.02, white ? 0 : 0.02);
    levelHoles(light, level, tint, kind, w, h);
    // The shade on a white product looks like a shadow on white: count both as product.
    const product = productBox(kind, w, h);
    if (white) spread(Math.max(0.008, near * 0.5), 0.02);
    return { light, shows: softened(kind, w, h), plain: Float32Array.from(kind, (k) => (k === PLAIN || k === HOLE ? 1 : 0)), white, product };
}

/** The pixel before a place between two pixels, and how far on towards the next it is. */
export function between(place: number, size: number): { first: number; share: number } {
    const inside = Math.min(size - 1, Math.max(0, place));
    const first = Math.min(Math.max(0, size - 2), Math.floor(inside));
    return { first, share: inside - first };
}

/** Middle value of each colour along the border. */
function rimColour(data: Uint8Array, w: number, h: number, onRim: (x: number, y: number) => boolean): number[] {
    return [0, 1, 2].map((c) => {
        const seen = new Uint32Array(256);
        let total = 0;
        for (let y = 0; y < h; y += 2) {
            for (let x = 0; x < w; x += 2) {
                if (!onRim(x, y)) continue;
                seen[data[(y * w + x) * 3 + c]]++;
                total++;
            }
        }
        let value = 0;
        for (let below = seen[0]; below < total / 2 && value < 255; below += seen[value]) value++;
        return Math.max(8, value);
    });
}

/** Solves six equations with three right-hand sides; null when they have no single answer. */
function solve(rows: Float64Array[]): Float64Array[] | null {
    const m = rows.map((row) => Float64Array.from(row));
    for (let c = 0; c < 6; c++) {
        let best = c;
        for (let r = c + 1; r < 6; r++) if (Math.abs(m[r][c]) > Math.abs(m[best][c])) best = r;
        [m[c], m[best]] = [m[best], m[c]];
        if (Math.abs(m[c][c]) < 1e-9) return null;
        for (let r = 0; r < 6; r++) {
            if (r === c) continue;
            const f = m[r][c] / m[c][c];
            for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
        }
    }
    return m.map((row, r) => Float64Array.from([row[6] / row[r], row[7] / row[r], row[8] / row[r]]));
}

/** Calls `each` with every group of touching pixels that `belongs` picks. */
function groups(n: number, w: number, belongs: (i: number) => boolean, each: (pixels: Int32Array) => void): void {
    const seen = new Uint8Array(n);
    const queue = new Int32Array(n);
    for (let start = 0; start < n; start++) {
        if (seen[start] || !belongs(start)) continue;
        let tail = 0;
        const take = (i: number) => {
            if (seen[i] || !belongs(i)) return;
            seen[i] = 1;
            queue[tail++] = i;
        };
        take(start);
        for (let head = 0; head < tail; head++) {
            const i = queue[head];
            const x = i % w;
            if (x > 0) take(i - 1);
            if (x < w - 1) take(i + 1);
            if (i >= w) take(i - w);
            if (i < n - w) take(i + w);
        }
        each(queue.subarray(0, tail));
    }
}

/**
 * Background the border cannot reach: inside a bag's handle, between a strap and
 * the bag. It is even, near the background's colour and has a sharp edge all
 * round. A see-through part of a bottle fades into the glass instead, and stays
 * part of the product. The light there is read from the hole itself.
 */
function levelHoles(light: Float32Array, level: Float32Array, tint: Float32Array, kind: Uint8Array, w: number, h: number): void {
    const n = w * h;
    const near = (i: number) => kind[i] === UNSEEN && Math.abs(level[i] - 1) <= 0.06 && Math.abs(tint[i]) <= 0.03;
    groups(n, w, near, (pixels) => {
        if (pixels.length < n * 0.0004) return;
        let sum = 0;
        let edge = 0;
        let sharp = 0;
        for (const i of pixels) {
            sum += level[i];
            for (const j of [i - 1, i + 1, i - w, i + w]) {
                if (j < 0 || j >= n || near(j)) continue;
                edge++;
                if (Math.abs(level[j] - level[i]) > 0.05 || Math.abs(tint[j]) > 0.08) sharp++;
            }
        }
        const mean = sum / pixels.length;
        let off = 0;
        for (const i of pixels) off += (level[i] - mean) ** 2;
        if (Math.sqrt(off / pixels.length) > 0.015 || sharp < edge * 0.6) return;
        for (const i of pixels) {
            kind[i] = HOLE;
            for (let c = 0; c < 3; c++) light[i * 3 + c] *= mean;
            level[i] /= mean;
        }
    });
}

/**
 * What is left once the background is taken away. A column or row counts when it
 * holds more than a speck of dust or a thin line of shadow. Null: no product found.
 */
function productBox(kind: Uint8Array, w: number, h: number): Box | null {
    const columns = new Uint32Array(w);
    const rows = new Uint32Array(h);
    for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0; x < w; x++, i++) {
            if (kind[i] !== UNSEEN) continue;
            columns[x]++;
            rows[y]++;
        }
    }
    const across = span(columns, h * SPECK);
    const down = span(rows, w * SPECK);
    return across && down ? { left: across[0], right: across[1], top: down[0], bottom: down[1] } : null;
}

function span(counts: Uint32Array, least: number): [number, number] | null {
    const first = counts.findIndex((count) => count >= least);
    if (first < 0) return null;
    let end = counts.length;
    while (counts[end - 1] < least) end--;
    return [first, end];
}

/** The background mask, two pixels into the edge of the product and with a soft end. */
function softened(kind: Uint8Array, w: number, h: number): Float32Array {
    const mask = Float32Array.from(kind, (k) => (k === UNSEEN ? 0 : 1));
    return blur(blur(widen(mask, w, h), w, h), w, h);
}

function widen(mask: Float32Array, w: number, h: number): Float32Array {
    const out = Float32Array.from(mask);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (mask[y * w + x] === 0) continue;
            for (let yy = Math.max(0, y - 2); yy <= Math.min(h - 1, y + 2); yy++) {
                for (let xx = Math.max(0, x - 2); xx <= Math.min(w - 1, x + 2); xx++) out[yy * w + xx] = 1;
            }
        }
    }
    return out;
}

function blur(mask: Float32Array, w: number, h: number): Float32Array {
    const out = new Float32Array(mask.length);
    for (let y = 0; y < h; y++) {
        const up = Math.max(0, y - 1) * w;
        const mid = y * w;
        const low = Math.min(h - 1, y + 1) * w;
        for (let x = 0; x < w; x++) {
            const l = Math.max(0, x - 1);
            const r = Math.min(w - 1, x + 1);
            out[mid + x] = (mask[up + l] + mask[up + x] + mask[up + r] + mask[mid + l] + mask[mid + x] + mask[mid + r]
                + mask[low + l] + mask[low + x] + mask[low + r]) / 9;
        }
    }
    return out;
}
