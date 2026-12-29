import type { HelperWork } from "@/lib/helper/protocol";
import { arch, clamp, ease, GLAD, OPEN, type Move, type Stage } from "./stage";

const { sin, cos, PI, abs, exp, floor } = Math;

/** How fast each drop leaves when he found it: sideways and up. */
const SPARKS = [
    [-182, -340],
    [-98, -430],
    [6, -470],
    [108, -410],
    [188, -330],
] as const;

/** Drops that fly off him, `t` seconds after they left. */
function sparks(on: Stage, t: number, first = 2, radius = 10): void {
    if (t < 0 || t >= 0.95) return;
    SPARKS.forEach(([x, y], i) => {
        const drop = { x: x * t, y: y * t + 490 * t * t, r: radius * clamp(t / 0.14) * clamp((0.95 - t) / 0.3) };
        // They start over from the middle unseen.
        if (t < 0.03) on.jump(first + i, { ...drop, r: 0 });
        else on.put(first + i, drop, 90, 1);
    });
}

/** All of him gathers in one flat drop, before he jumps out of it. */
function gather(on: Stage): void {
    for (let i = 0; i < 7; i++) on.put(i, { x: ((i % 3) - 1) * 9, y: 12, w: 8, r: i < 2 ? 32 : 12 }, 30, 0.8);
    on.melt(34);
}

/** Happy eyes that hop and come to rest, `t` seconds in. */
function glad(on: Stage, t: number): void {
    const hop = t < 1.75 ? -17 * abs(sin((PI * t) / 0.58)) * exp(-0.5 * t) : 0;
    on.look(0, 0);
    on.eyes((side) => ({ ...GLAD, x: side * 4, y: GLAD.y + hop }), 21, 0.42);
    on.melt(20);
}

/** Two strokes to a heart, fat at the top and leaning on each other at the tip. `unseen`: it starts over somewhere else. */
function heart(on: Stage, pieces: readonly [number, number], { x, y, size, turn }: { x: number; y: number; size: number; turn: number }, unseen = false): void {
    pieces.forEach((piece, i) => {
        const side = i ? 1 : -1;
        const [dx, dy] = [side * 10.5 * size, 5 * size];
        const stroke = { x: x + dx * cos(turn) - dy * sin(turn), y: y + dx * sin(turn) + dy * cos(turn), h: 25 * size, r: 14.5 * size, taper: -0.56, turn: turn + side * 0.44 };
        if (unseen) on.jump(piece, { ...stroke, r: 0 });
        else on.put(piece, stroke, 24, 0.5);
    });
}

/** A voice's height, 0 to 1: beats of two speeds, so it never looks like a loop. */
function voice(clock: number, bar: number): number {
    const beat = 0.7 + 0.3 * sin(clock * 3.1) * sin(clock * 1.27 + 1);
    return clamp((0.5 + 0.5 * sin(clock * (9 + bar * 1.7) + bar * 2.3) * cos(clock * (4.3 + bar * 0.6) + bar)) * beat * 1.25);
}

/** The eyes melt into one drop, churn, and part again. */
function churn(on: Stage, t: number, round: number, turns: number): void {
    const at = t / round;
    const one = 1 - ease((at - 0.3) / 0.16) + ease((at - 0.86) / 0.12);
    const turn = turns * PI + PI * ease((at - 0.3) / 0.7) + one * on.clock * 3.1;
    for (const i of [0, 1]) {
        const far = 60 * (1 - one) + 17 * one;
        on.put(i, { x: cos(turn + i * PI) * far, y: sin(turn + i * PI) * far * 0.8, r: 25 + 5 * one }, 20, 0.6);
    }
    for (let i = 2; i < 5; i++) {
        const a = i * 2.1 - on.clock * 2.6;
        const far = 22 + 9 * sin(on.clock * 4.1 + i * 2);
        if (one > 0.5) on.put(i, { x: cos(a) * far, y: sin(a) * far, r: 24 }, 16, 0.5);
        else on.put(i, { x: on.x(i % 2), y: on.y(i % 2), r: 6 }, 16, 0.8);
    }
    // Two small drops go round the whole time.
    for (const i of [5, 6]) {
        const a = on.clock * 1.9 + i * PI;
        const far = 74 + 8 * sin(on.clock * 2.3 + i);
        on.put(i, { x: cos(a) * far, y: sin(a) * far * 0.82, r: 8.5 }, 14, 0.7);
    }
    on.melt(36);
}

/** Two drops chase each other along a lying eight, each with a tail. */
function chase(on: Stage, t: number): void {
    for (let i = 0; i < 8; i++) {
        const [one, behind] = [i % 2, floor(i / 2)];
        const a = t * 3.6 + one * PI - behind * 0.33;
        on.put(i, { x: 82 * sin(a), y: 40 * sin(2 * a), r: 25 - 5.5 * behind }, 30, 0.8);
    }
    on.melt(30);
}

/** What he turns into while the server looks something up (`doing` in lib/helper/tool.ts). */
const WORK = {
    /** Orders: a magnifier goes from one to the next, and each grows under it. */
    search: {
        hold: 0.7,
        still: 1.12,
        play(on, t) {
            const spot = (k: number) => ({ x: on.start * (92 - 46 * k), y: k % 2 ? -30 : 30 });
            // There and back again, resting a moment on each.
            const way = (t / 0.46) % 8;
            const step = floor(way);
            const at = (k: number) => spot(k <= 4 ? k : 8 - k);
            const [from, to, gone] = [at(step), at(step + 1), ease((way - step) / 0.62)];
            const lens = { x: from.x + (to.x - from.x) * gone, y: from.y + (to.y - from.y) * gone - 6 * arch(gone) };
            on.put(0, { ...lens, w: 108, r: 9, bend: 1 / 36, turn: -PI / 4 }, 24, 0.7);
            on.put(1, { x: lens.x + 43, y: lens.y + 43, w: 17, r: 11, turn: PI / 4 }, 24, 0.6);
            for (let k = 0; k < 5; k++) {
                const { x, y } = spot(k);
                const under = clamp(1 - Math.hypot(x - lens.x, y - lens.y) / 30);
                on.put(2 + k, { x, y, r: 6.5 + 9 * under }, 20, 0.6);
            }
            on.melt(12);
        },
    },
    /** Numbers: bars rise on a line, one after the other, sink a little, and rise higher. */
    count: {
        hold: 0.7,
        still: 0.9,
        play(on, t) {
            const [each, every] = [0.12, 1.3];
            for (let k = 0; k < 5; k++) {
                const own = t - k * each;
                const round = floor(own / every);
                const high = 0.2 + 0.15 * k + 0.22 * abs(sin(round * 2.4 + k * 1.9));
                const h = 60 * (own < 0 ? 0 : own % every > every - 0.17 ? 0.1 : high);
                on.put([0, 2, 3, 4, 1][k], { x: on.start * (84 - 42 * k), y: 52 - h, h, r: 14 }, 18, 0.4);
            }
            on.put(5, { y: 82, w: 104, r: 4.5 }, 16, 0.8);
            on.melt(10);
        },
    },
    /** Stock: boxes fall and pile up. */
    stock: {
        hold: 0.8,
        still: 1.7,
        play(on, t) {
            const at = t % 2.9;
            const lands = [0, 0, 0.12, 0.36, 0.56, 0.84];
            [[-50, 54], [50, 54], [0, 54], [-25, 3], [25, 3], [0, -48]].forEach(([x, y], i) => {
                const box = { x, y, w: 14, h: 14, r: 8.5 };
                // The two corners are his eyes: they stay, and at the end the others melt back into them.
                if (i < 2) return on.put(i, box, 22, 0.35);
                const falls = at - lands[i];
                if (at > 2.5) on.put(i, { ...box, x: x ? 2 * x : 50, y: 54 }, 26, 0.9);
                else if (falls < 0) on.jump(i, { ...box, y: -210, r: 0 });
                else on.put(i, { ...box, y: Math.min(y, -210 + 2300 * falls * falls), turn: falls < 0.3 ? 0.16 * (i % 2 ? -1 : 1) : 0 }, falls < 0.34 ? 60 : 22, falls < 0.34 ? 0.9 : 0.35);
                if (at < 2.5 && on.passes(t - at + lands[i] + 0.31)) on.kick(0, 0, 0.9);
            });
            on.melt(at > 2.5 ? 20 : 9);
        },
    },
    /** Money: coins are counted from one pile to the other. */
    money: {
        hold: 0.8,
        still: 0.62,
        play(on, t) {
            const [coins, each] = [6, 0.36];
            const round = floor(t / (coins * each));
            const from = round % 2 ? -1 : 1;
            for (let k = 0; k < coins; k++) {
                const flown = t / each - round * coins - k;
                const place = (side: number, height: number) => ({ x: side * 54, y: 62 - height * 19 });
                const [a, b] = [place(from, coins - 1 - k), place(-from, k)];
                // The top coin goes first, so what was last down is first up.
                const go = ease(flown);
                const air = arch(clamp(flown));
                const x = a.x + (b.x - a.x) * go;
                const y = a.y + (b.y - a.y) * go - 74 * air;
                on.put([1, 2, 3, 4, 5, 0][k], { x, y, w: 27 - 24 * air, r: 7.5 + 17 * air, turn: from * -PI * go }, 44, 0.8);
            }
            on.melt(7);
        },
    },
    /** A change he prepares: a pencil writes line after line. */
    write: {
        hold: 0.8,
        still: 1.2,
        play(on, t) {
            const [each, rows] = [0.72, 3];
            const at = t % (each * rows + 0.5);
            const row = Math.min(rows - 1, floor(at / each));
            const written = (k: number) => ease((at - k * each) / 0.6);
            const gone = ease((at - each * rows - 0.12) / 0.2);
            const ends = (k: number) => on.start * (84 - (k === rows - 1 ? 92 : 168) * written(k));
            const y = (k: number) => -62 + 36 * k;
            for (let k = 0; k < rows; k++) on.put(3 + k, { x: (on.start * 84 + ends(k)) / 2, y: y(k), w: abs(on.start * 84 - ends(k)) / 2, r: at > k * each ? 7.5 * (1 - gone) : 0 }, k > row ? 60 : 40, 0.9);
            // It hangs down from its point, so that it never covers what is written.
            const point = { x: ends(row), y: y(row) + 5 + 3 * sin(at * 36) * arch(written(row)) };
            // In the right hand, whichever way the words go.
            const along = (far: number) => ({ x: point.x + 0.5 * far, y: point.y + 0.866 * far, turn: -PI / 6 });
            on.put(1, { ...along(17), h: 9, r: 8.5, taper: 0.78 }, 30, 0.75);
            on.put(0, { ...along(72), h: 27, w: 7, r: 7.5 }, 30, 0.75);
            on.melt(6);
        },
    },
    /** How to do something: he hops up the steps, one by one. */
    steps: {
        hold: 0.7,
        still: 1.02,
        play(on, t) {
            const each = 0.4;
            const at = (t / each) % 5;
            const step = floor(at);
            const stair = (k: number) => ({ x: on.start * (87 - 58 * k), y: 66 - 31 * k });
            for (let k = 0; k < 4; k++) {
                const { x, y } = stair(k);
                const landed = step === k ? exp(-9 * (at - step)) : 0;
                on.put([1, 2, 3, 4][k], { x, y: y + 7 * landed, w: 17, r: 8.5 }, 26, 0.45);
            }
            // The last hop is off the top and back to the first step.
            const [a, b] = [stair(Math.min(step, 3)), stair(step >= 4 ? 0 : Math.min(step + 1, 3))];
            const hop = at - step;
            const high = step === 3 ? 58 : 44;
            const ball = step === 4 ? { x: a.x + (b.x - a.x) * hop, y: a.y - 30 + (b.y - a.y) * hop - 40 * arch(hop) } : { x: a.x + (b.x - a.x) * hop, y: a.y - 30 + (b.y - a.y) * hop - high * arch(hop) };
            on.put(0, { ...ball, r: 19 }, 60, 0.9);
            on.melt(10);
        },
    },
    /** What needs the person now: he goes down the list, row by row. */
    list: {
        hold: 0.7,
        still: 0.3,
        play(on, t) {
            const at = (t / 0.46) % 3.6;
            for (let k = 0; k < 3; k++) {
                const here = clamp(1.25 - abs(at - k - 0.5) * 1.6);
                const y = -50 + 50 * k;
                on.put([0, 2, 1][k], { x: on.start * (84 - 3 * here), y, r: 12 + 7 * here }, 20, 0.5);
                on.put(3 + k, { x: on.start * ([-16, -2, -10][k] - 6 * here), y, w: [58, 44, 52][k], r: 7 + 4 * here }, 20, 0.6);
            }
            on.melt(9);
        },
    },
} as const satisfies Record<HelperWork, Move>;

/** What he shows until the conversation moves on. One that `lasts` ends by itself, and he is calm again. */
export const MOODS = {
    /** Calm: he breathes. Looking around and blinking he does by himself (face.ts). */
    idle: {
        still: 1,
        play(on) {
            on.eyes((side) => {
                const breath = sin(on.clock * 1.9 + side * 0.8);
                return { y: 3 * sin(on.clock * 1.3 + side * 0.35), h: OPEN.h + 3 * breath, r: OPEN.r - 1.2 * breath };
            });
        },
    },
    /** He follows words, yours while you type and his own while they come: along the line, then back for the next one. */
    read: {
        still: 0,
        play(on) {
            on.look(on.start * (0.25 - 0.5 * ((on.clock % 1.5) / 1.5)), 0.29);
            on.eyes({ h: 34, r: 25 }, 15, 0.62);
            on.melt(24);
        },
    },
    /** Five bars that move like the voice he hears. */
    listen: {
        still: 0,
        play(on) {
            [0, 1, 2, 3, 4].forEach((i) => {
                // The eyes become the bars beside the middle; the outer two stay lower.
                const place = [-1, 1, 0, -2, 2][i];
                const high = voice(on.clock, place + 2) * on.loud * (abs(place) === 2 ? 0.72 : 1);
                on.put(i, { x: place * 51, h: 5 + 62 * high, r: 15.5 + 1.5 * high }, 22, 0.5);
            });
            on.melt(16);
        },
    },
    /** Nothing to show yet: he melts and churns; when it takes long, another dance in between. */
    think: {
        still: 0.4,
        play(on, t) {
            const [melting, chasing] = [2.5, 1.75];
            const at = t % (melting + chasing);
            if (at < melting) churn(on, at, melting, floor(t / (melting + chasing)));
            else chase(on, at - melting);
        },
    },
    ...WORK,
    /** Someone said hello: a hand comes up beside him and waves. */
    wave: {
        hold: 1.5,
        still: 0.47,
        play(on, t) {
            const out = ease(t / 0.2);
            const at = t % 2.4;
            const swing = 0.02 + 0.3 * sin(at * 13) * ease(at / 0.15) * (1 - ease((at - 1.35) / 0.35));
            const wrist = { x: 161, y: 56 };
            const along = (far: number, aside = 0) => ({ x: wrist.x + far * sin(swing) + aside * cos(swing), y: wrist.y - far * cos(swing) + aside * sin(swing), turn: swing });
            on.look(0.08 * out, 0);
            on.body({ x: -47 * out, lean: 0.03 * out }, 14, 0.5);
            on.eyes(t < 0.95 ? OPEN : (side) => ({ ...GLAD, x: side * 4 }), 18, 0.45);
            // A palm, four fingers and a thumb. They swing loosely once they are out, not on the way.
            const calm = out < 1 ? 0.95 : 0.55;
            on.put(2, { ...along(20 * out), w: 6 * out, h: 6 * out, r: 15.5 * out }, 34, calm);
            for (const k of [0, 1, 2, 3]) on.put(3 + k, { ...along([49, 57, 56, 47][k] * out, (-17 + 11.8 * k) * out), h: 14 * out, r: 5.7 * out, turn: swing + 0.08 * (k - 1.5) }, 34, calm);
            on.put(7, { ...along(23 * out, -27 * out), h: 8 * out, r: 6 * out, turn: swing - 0.9 }, 34, calm);
            on.melt(7);
        },
    },
    /** Someone thanked him: hearts in his eyes, and small ones that float off. */
    love: {
        hold: 1.4,
        still: 1,
        play(on, t) {
            const beat = abs(sin(t * 5.6));
            on.body({ y: -4 * beat }, 24, 0.6);
            for (const i of [0, 1]) heart(on, i ? [1, 3] : [0, 2], { x: (i ? 1 : -1) * 60, y: 0, size: 1.12 + 0.12 * beat, turn: (i ? 1 : -1) * 0.1 });
            const flown = (t - 0.35) / 1.5;
            if (flown > 0) {
                const rise = flown % 1;
                const side = (floor(flown) + (on.luck < 0.5 ? 0 : 1)) % 2 ? 1 : -1;
                heart(on, [4, 5], { x: side * (136 + 5 * sin(t * 4)), y: 20 - 125 * rise, size: 0.42 * arch(rise * 0.92 + 0.04), turn: 0.2 * sin(t * 4) }, rise < 0.04);
            }
            on.melt(6);
        },
    },
    /** Found it: one squeeze, then happy eyes that hop, and drops that fly. */
    done: {
        lasts: 3.4,
        still: 3,
        play(on, t) {
            if (t < 0.17) return gather(on);
            glad(on, t - 0.17);
            sparks(on, t - 0.17);
        },
    },
    /** Better than the time before: stars in his eyes, and drops go up like fireworks. */
    proud: {
        lasts: 3.8,
        still: 0.72,
        play(on, t) {
            if (t < 0.17) return gather(on);
            const at = t - 0.17;
            const beat = abs(sin(at * 5.2)) * exp(-0.35 * at);
            on.look(0, 0);
            on.eyes((side) => ({ x: side * 6, y: 2 - 9 * beat, h: 47 + 7 * beat, r: 9, star: 1, turn: side * 0.22 * sin(at * 2.6) }), 20, 0.4);
            sparks(on, at % 1.15);
            on.melt(10);
        },
    },
    /** The change is really made: he turns into a tick, then he is glad. */
    made: {
        lasts: 3.9,
        hold: 0.9,
        still: 0.7,
        play(on, t) {
            if (t > 1.05) return glad(on, t - 1.05);
            const long = ease((t - 0.13) / 0.2);
            on.put(0, { x: -33, y: 21, w: 22, r: 15, turn: PI / 4 }, 26, 0.55);
            on.put(1, { x: -17 + 36 * long, y: 37 - 41 * long, w: 54 * long, r: 15, turn: -0.85 }, 26, 0.5);
            sparks(on, t - 0.3, 2, 9);
            on.melt(14);
        },
    },
    /** Nothing there: he looks for it, and one tear gathers, lets go and lands. */
    sorry: {
        lasts: 7.2,
        still: 1.2,
        play: (on, t) => weep(on, t),
    },
    /** The shop did not let the change through: he shakes his head, and is sorry. */
    refused: {
        lasts: 7.2,
        hold: 0.9,
        still: 0.1,
        play(on, t) {
            if (t > 1.15) return weep(on, t - 1.15);
            on.look(0.42 * sin(t * 12.5) * exp(-1.1 * t), 0);
            on.eyes({ y: 4, w: 21, r: 11 }, 26, 0.6);
        },
    },
    /** Not wanted, or taken back. All right, then: a nod. */
    nod: {
        lasts: 0.95,
        hold: 0.6,
        still: 0.2,
        play(on, t) {
            on.look(0, 0.42 * abs(sin((t * PI) / 0.4)) * (t < 0.8 ? 1 : 0));
            on.eyes({ h: 38, r: 26 }, 20, 0.6);
        },
    },
    /** A change waits for the tap: he looks at the card, then at you. */
    wait: {
        still: 2,
        play(on, t) {
            const at = t % 5.2;
            const asks = at > 1.7 && at < 4.4;
            on.look(asks ? 0 : 0.1 * on.start, asks ? 0 : 0.36);
            on.body({ lean: asks ? 0.09 : 0 }, 9, 0.5);
            on.eyes(asks ? { y: -4, h: 51, r: 28 } : { h: 40, r: 26 }, 15, 0.5);
        },
    },
    /** It waits, and the new price is far from the old one: one eye narrow, one wide. */
    wary: {
        still: 2,
        play(on, t) {
            const asks = t % 4.6 > 1.5;
            on.look(asks ? 0 : 0.08 * on.start, asks ? 0 : 0.34);
            on.body({ lean: asks ? 0.08 : 0.03 }, 10, 0.5);
            on.eyes((side) => (side === on.start ? { y: -7, h: 54, r: 28 } : { y: 6, h: 38, r: 27, lid: 0.42, tilt: -0.16 * side }), 15, 0.5);
        },
    },
} as const satisfies Record<string, Move>;
export type Mood = keyof typeof MOODS;

function weep(on: Stage, t: number): void {
    const at = t % 3.6;
    const away = at < 1.7 ? -1 : 1;
    const shut = at > 1.62 && at < 1.76;
    on.look(0, 0);
    on.eyes((side) => {
        const place = { x: side * -3 + away * 11, y: 14 + 3 * sin(on.clock * 1.6), turn: side * -0.32 };
        return shut ? { ...place, w: 14, r: 8 } : { ...place, h: 25, r: 23 };
    }, shut ? 44 : 12, shut ? 0.9 : 0.6);
    const tear = (t + 0.2) % 3.6;
    const x = on.x(0) - 12;
    const y = on.y(0) + 34;
    const loose = tear - 1.25;
    const fallen = loose < 0 ? 24 * ease(tear / 1.25) : 24 + 30 * loose + 560 * loose * loose;
    if (tear < 0.1) on.jump(2, { x, y: y - 14 });
    else if (fallen < 96) on.put(2, { x, y: y + fallen - 14, h: loose > 0 ? 6 : 0, r: 6 + 5.5 * ease(tear / 1.1) }, 70, 1);
    else {
        // It lands, spreads and dries at once: one that stays looks like a stray line.
        const wet = clamp((2 - tear) / 0.4);
        on.put(2, { x: on.x(2), y: y + 82, w: 15 * wet, r: 4.5 * wet }, 46, 1);
    }
    on.melt(24);
}
