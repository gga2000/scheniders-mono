/**
 * The page as Bimo sees it: edges he can stand on, and things he never covers
 * (words, numbers, pictures, buttons). Pure numbers; components/helper/page
 * reads them off the screen. Pixels of the page's own content, y grows
 * downwards, so scrolling changes nothing but the view.
 */

const { abs, min, max, sqrt } = Math;

export type Box = { left: number; top: number; right: number; bottom: number };
export type Ledge = Box & {
    id: string;
    /** An order's card, a box of the toolbar, or the panel with the filters. */
    kind: "card" | "bar" | "panel";
    /** Lines from its top to its bottom that he can slide down. */
    poles?: readonly number[];
};
export type World = {
    /** From the top of the page to the bottom. */
    ledges: readonly Ledge[];
    things: readonly Box[];
    /** What the merchant sees of the page right now, under the top bar. */
    view: Box;
};
export type Place = { ledge: Ledge; x: number };

/** His own size, standing on his legs, and half his width with a little air. */
export const STANDS = 45;
export const HALF = 21;
/** Round corners are no place to stand on. */
export const CORNER = 16;
/** A free stretch shorter than this is no place to stop: he moves a little even when he stands. */
const ELBOWS = 10;

export const EMPTY: World = { ledges: [], things: [], view: { left: 0, top: 0, right: 0, bottom: 0 } };

/** Whether nothing he must not cover lies in this box. */
export function isClear({ things }: World, box: Box): boolean {
    return !things.some((thing) => thing.left < box.right && thing.right > box.left && thing.top < box.bottom && thing.bottom > box.top);
}

/** How much free height there is over the edge between these two points, up to `most`. */
export function headroom({ things, view }: World, ledge: Box, left: number, right: number, most = 160): number {
    let ceiling = Math.max(view.top, ledge.top - most);
    for (const thing of things) {
        if (thing.left >= right || thing.right <= left || thing.top >= ledge.top) continue;
        ceiling = Math.max(ceiling, thing.bottom);
    }
    return Math.max(0, ledge.top - ceiling);
}

/** The stretches of this strip that no thing touches, for something so wide to each side of its middle. */
function gaps({ things }: World, { left, right, top, bottom }: Box, onLeft: number, onRight = onLeft): [number, number][] {
    let free: [number, number][] = right - left >= onLeft + onRight ? [[left + onLeft, right - onRight]] : [];
    for (const thing of things) {
        if (thing.top >= bottom || thing.bottom <= top) continue;
        const [from, to] = [thing.left - onRight, thing.right + onLeft];
        free = free.flatMap(([a, b]): [number, number][] => {
            if (to <= a || from >= b) return [[a, b]];
            return [...(from > a ? [[a, from] as [number, number]] : []), ...(to < b ? [[to, b] as [number, number]] : [])];
        });
    }
    return free.filter(([a, b]) => b - a >= ELBOWS);
}

/** Where on this edge he can stand upright. */
export function spots(world: World, ledge: Ledge, tall = STANDS, half = HALF): [number, number][] {
    return gaps(world, { left: ledge.left + CORNER, right: ledge.right - CORNER, top: ledge.top - tall, bottom: ledge.top }, half);
}

/** Free pixels around his feet: to the left, to the right, over the edge and under it. Or an end of the edge, with room to lean out over it. */
export type Room = readonly [left: number, right: number, over: number, under: number] | "end";

/** Where he stands at the end of an edge, and what he takes there: back over the edge, out of it, and up. */
const BRINK = { off: 11, back: 48, out: 42, over: 54 };
function brinks(world: World, { left, right, top }: Ledge): [number, number][] {
    const { view } = world;
    if (top - BRINK.over < view.top || top + 8 > view.bottom) return [];
    const ends = [
        [left + BRINK.off, -1],
        [right - BRINK.off, 1],
    ];
    return ends.flatMap(([x, way]): [number, number][] => {
        const [back, out] = [x - way * BRINK.back, x + way * BRINK.out];
        const box = { left: min(back, out), right: max(back, out), top: top - BRINK.over, bottom: top };
        return box.left >= view.left && box.right <= view.right && isClear(world, box) ? [[x, x]] : [];
    });
}

/** Where on this edge he has so much room around his feet, all of it in view. */
export function rooms(world: World, ledge: Ledge, needs: Room): [number, number][] {
    if (needs === "end") return brinks(world, ledge);
    const { view } = world;
    const [left, right, over, under] = needs;
    const [top, bottom] = [ledge.top - over, ledge.top + under];
    if (top < view.top || max(bottom, ledge.top + 8) > view.bottom) return [];
    return gaps(world, { left: max(ledge.left + CORNER / 2, view.left), right: min(ledge.right - CORNER / 2, view.right), top, bottom }, left, right);
}
/** Whether this point is in one of these stretches. */
export const isIn = (stretches: readonly [number, number][], x: number) => stretches.some(([from, to]) => x >= from - 0.5 && x <= to + 0.5);

/** Half of what he takes on his way down or up: he gets wide when he lands. */
const FALLS = 25;
/** Where he can come down (or go up) in front of everything between two heights without covering a thing. */
export function shafts(world: World, { left, right, top, bottom }: Box, half = FALLS): [number, number][] {
    return gaps(world, { left, right, top, bottom }, half);
}

/** The point of these stretches that is closest to `x`. Null when there are none. */
export function closest(stretches: readonly [number, number][], x: number): number | null {
    let best: number | null = null;
    for (const [from, to] of stretches) {
        const at = Math.min(to, Math.max(from, x));
        if (best === null || Math.abs(at - x) < Math.abs(best - x)) best = at;
    }
    return best;
}

/** A point somewhere in these stretches; `luck` from 0 to 1 says where. The longer a stretch, the likelier. */
export function somewhere(stretches: readonly [number, number][], luck: number): number | null {
    let along = luck * stretches.reduce((sum, [from, to]) => sum + to - from, 0);
    for (const [from, to] of stretches) {
        if (along <= to - from) return from + along;
        along -= to - from;
    }
    return stretches.at(-1)?.[1] ?? null;
}

const holds = (ledge: Box, x: number) => x >= ledge.left + CORNER / 2 && x <= ledge.right - CORNER / 2;

/** The first edge under this point. */
export function ledgeUnder({ ledges }: World, x: number, y: number): Ledge | null {
    let under: Ledge | null = null;
    for (const ledge of ledges) if (holds(ledge, x) && ledge.top >= y && (!under || ledge.top < under.top)) under = ledge;
    return under;
}

/** Between two boxes there is never more than this. */
const GAP = 30;
/** Where the box right over this edge ends, when there is just a gap between them that he can seep into. */
export function gapOver({ ledges }: World, { top }: Ledge, x: number): number | null {
    const over = max(...ledges.filter((box) => box.bottom < top && box.left < x && box.right > x).map(({ bottom }) => bottom));
    return top - over < GAP ? over : null;
}

/** Whether all of him would show there. */
export const isInView = ({ view }: World, ledge: Box, tall = STANDS) => ledge.top - tall >= view.top && ledge.top <= view.bottom - 8;

/* ---- From one edge to another ---- */

/** One step of a way: he walks to `from` on the edge he is on, and then `how` brings him to `to` on the next one. */
export type Hop = { how: "hop" | "down" | "up" | "behind"; from: number; to: Place };

/** Between boxes of the toolbar: this far and no further, or he would look like he flies. Up is from its row to the one with the pills. */
const HOP = 120;
const HOP_UP = 90;
/** How high he hops where nothing is in the way. */
const HOPS_OVER = 26;

/** How high over an edge he may jump without touching what is above it. */
export const jumpRoom = (world: World, { ledge, x }: Place, most: number) => min(most, max(4, headroom(world, ledge, x - 20, x + 20) - STANDS - 2));
/** The top of a hop, over the higher one of both edges. */
export const hopRoom = (world: World, from: Place, to: Place) => min(jumpRoom(world, from, HOPS_OVER), jumpRoom(world, to, HOPS_OVER));

type Point = { x: number; y: number };
/** A jump in numbers: the curve he flies, and the one he looks along before he goes. `over`: so many pixels above the higher end. */
export function leapOf({ x, y }: Point, to: Point, over: number, gravity: number) {
    const up = max(y - to.y, 0) + over;
    const lift = sqrt(2 * gravity * up);
    const takes = lift / gravity + sqrt((2 * max(0, up + to.y - y)) / gravity);
    const vx = (to.x - x) / takes;
    return { takes, vx, at: (t: number) => ({ x: x + vx * t, y: y - lift * t + (gravity * t * t) / 2, vy: gravity * t - lift }) };
}
/** His body in the air, a little less than all of it. */
const BODY = { half: 15, top: 40, bottom: 3 };
/** Whether he covers nothing on the way of a hop. */
function canHop(world: World, from: Place, to: Place): boolean {
    const { takes, at } = leapOf({ x: from.x, y: from.ledge.top }, { x: to.x, y: to.ledge.top }, hopRoom(world, from, to), 1);
    for (let part = 0.1; part < 0.99; part += 0.1) {
        const { x, y } = at(part * takes);
        if (!isClear(world, { left: x - BODY.half, right: x + BODY.half, top: y - BODY.top, bottom: y - BODY.bottom })) return false;
    }
    return true;
}

/** How he could get from one edge to the other in one go, starting nearest to `x`. Null when he can't. */
export function hopBetween(world: World, from: Ledge, to: Ledge, x: number): Hop | null {
    // Side by side: over the gap.
    const across = to.left > from.right ? to.left - from.right : from.left > to.right ? from.left - to.right : -1;
    if (across >= 0) {
        if (across > HOP || Math.abs(to.top - from.top) > HOP_UP) return null;
        const onRight = to.left > from.right;
        const leaves = closest(spots(world, from), onRight ? from.right : from.left);
        const lands = closest(spots(world, to), onRight ? to.left : to.right);
        if (leaves === null || lands === null || Math.abs(lands - leaves) > HOP + 4 * HALF) return null;
        const place = { ledge: to, x: lands };
        return canHop(world, { ledge: from, x: leaves }, place) ? { how: "hop", from: leaves, to: place } : null;
    }
    const [upper, lower] = from.top <= to.top ? [from, to] : [to, from];
    if (upper.top === lower.top) return null;
    // Nothing between them where he could stand, or it is not one step.
    const passes = world.ledges.filter((other) => other !== upper && other !== lower && other.top > upper.top && other.top < lower.top && other.left < min(upper.right, lower.right) && other.right > max(upper.left, lower.left));
    if (passes.some((other) => spots(world, other).length > 0)) return null;
    const box = { left: Math.max(upper.left, lower.left) + CORNER, right: Math.min(upper.right, lower.right) - CORNER, top: upper.top - STANDS, bottom: lower.top };
    const open = passes.length > 0 ? null : closest(shafts(world, box), x);
    if (open !== null) return { how: from === upper ? "down" : "up", from: open, to: { ledge: to, x: open } };
    const [on, off] = beside(world, upper, lower, x) ?? [];
    if (on !== undefined && off !== undefined) return { how: "hop", from: from === upper ? on : off, to: { ledge: to, x: from === upper ? off : on } };
    // No free way in front of it. It is a box with a back: he goes behind it.
    const leaves = closest(spots(world, from), x);
    const lands = leaves === null ? null : closest(spots(world, to), leaves);
    return leaves === null || lands === null ? null : { how: "behind", from: leaves, to: { ledge: to, x: lands } };
}

/** From an end of the upper edge he can get past it, where the lower one goes on: his place on the upper one, and on the lower one. The nearest to `x`. */
function beside(world: World, upper: Ledge, lower: Ledge, x: number): [number, number] | null {
    const stays = spots(world, upper);
    const ways = [
        [upper.left, max(lower.left + CORNER, upper.left - HOP), upper.left],
        [upper.right, upper.right, min(lower.right - CORNER, upper.right + HOP)],
    ].flatMap(([end, left, right]): [number, number][] => {
        // As far as the next box in the row.
        const walls = world.ledges.filter((other) => other !== upper && other !== lower && other.top < lower.top && other.bottom > upper.top && other.right > left && other.left < right);
        const [from, to] = [max(left, ...walls.map((wall) => (wall.right <= end ? wall.right : left))), min(right, ...walls.map((wall) => (wall.left >= end ? wall.left : right)))];
        const off = closest(shafts(world, { left: from, right: to, top: upper.top - STANDS, bottom: lower.top }), end);
        const on = closest(stays, end);
        return on === null || off === null || abs(on - off) > HOP || !canHop(world, { ledge: upper, x: on }, { ledge: lower, x: off }) ? [] : [[on, off]];
    });
    return ways.sort((one, other) => abs(one[0] - x) - abs(other[0] - x))[0] ?? null;
}

/** The way with the fewest steps to this edge. Null when there is none. */
export function routeTo(world: World, from: Place, to: Ledge): Hop[] | null {
    if (from.ledge.id === to.id) return [];
    const came = new Map<string, { hop: Hop; before: Place }>();
    const queue: Place[] = [from];
    for (let place = queue.shift(); place; place = queue.shift()) {
        for (const next of world.ledges) {
            if (next.id === from.ledge.id || came.has(next.id) || !isInView(world, next)) continue;
            const hop = hopBetween(world, place.ledge, next, place.x);
            if (!hop) continue;
            came.set(next.id, { hop, before: place });
            if (next.id !== to.id) {
                queue.push(hop.to);
                continue;
            }
            const way: Hop[] = [];
            for (let step = came.get(to.id); step; step = came.get(step.before.ledge.id)) way.unshift(step.hop);
            return way;
        }
    }
    return null;
}
