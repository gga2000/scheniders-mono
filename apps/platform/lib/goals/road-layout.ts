/**
 * The road of a shop, drawn: seven shops on flat ground, each a step higher than
 * the one before, with a soft climb between them. Pure, no DOM.
 */

export const ROAD_W = 1160;
export const ROAD_H = 500;

/** Each shop: how far its drawing reaches from its middle, its size against that drawing, and how high its ground lies. */
export const SHOPS = [
    { half: 84, scale: 0.36, ground: 0 },
    { half: 122, scale: 0.38, ground: 11 },
    { half: 92, scale: 0.42, ground: 27 },
    { half: 114, scale: 0.47, ground: 46 },
    { half: 124, scale: 0.52, ground: 70 },
    { half: 130, scale: 0.6, ground: 116 },
    { half: 179, scale: 0.65, ground: 142 },
] as const;
/** The names and dates under the small shops are wider than the shops. */
const WORDS_W = 100;
const EDGE = 26;
/** The ground of the first shop, from the bottom: under it are the names. */
const FOOT = 118;
/** The climb the shop is on is wider than the others: its number stands over it. */
const NOW_GAP = 108;

export interface RoadShop {
    x: number;
    y: number;
    scale: number;
}

export interface RoadLayout {
    shops: RoadShop[];
    /** The ridge, from edge to edge. */
    line: string;
    /** Where the shop stands now, on the climb after its stage; null at the last stage, which has none. Its words go in the middle of the climb (`over`), above the higher ground (`top`). */
    now: { x: number; y: number; over: number; top: number } | null;
}

/** `stage` is where the shop stands (1 to 7), `way` how much of the climb after it is behind it (0 to 1). */
export function layoutRoad(stage: number, way: number): RoadLayout {
    const wide = SHOPS.map(({ half, scale }) => Math.max(WORDS_W, 2 * half * scale));
    const climbs = SHOPS.length - 1;
    const wider = stage >= 1 && stage <= climbs ? NOW_GAP : 0;
    const gap = (ROAD_W - 2 * EDGE - wide.reduce((all, w) => all + w, 0) - wider) / climbs;

    let left = EDGE;
    const shops = SHOPS.map(({ scale, ground }, i): RoadShop => {
        const x = left + wide[i] / 2;
        left += wide[i] + gap + (i === stage - 1 ? wider : 0);
        return { x, y: ROAD_H - FOOT - ground, scale };
    });

    const flat = wide.map((w) => w / 2 + 3);
    let line = `M0,${shops[0].y}`;
    let now: RoadLayout["now"] = null;
    shops.forEach((shop, i) => {
        const from = shop.x + flat[i];
        line += `L${from},${shop.y}`;
        const next = shops[i + 1];
        if (!next) return;
        const to = next.x - flat[i + 1];
        const mid = (from + to) / 2;
        line += `C${mid},${shop.y} ${mid},${next.y} ${to},${next.y}`;
        if (i !== stage - 1) return;
        // The same curve at `way` of itself, with its dot clear of the two shops.
        const t = Math.min(0.9, Math.max(0.1, way));
        const [a, b, c, d] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
        now = { x: a * from + (b + c) * mid + d * to, y: (a + b) * shop.y + (c + d) * next.y, over: mid, top: next.y };
    });
    return { shops, line: `${line}L${ROAD_W},${shops[shops.length - 1].y}`, now };
}
