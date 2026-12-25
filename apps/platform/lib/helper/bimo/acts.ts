import { arch, clamp, ease, GLAD, OPEN, SHUT, type Move, type Stage } from "./stage";

const { sin, cos, PI, abs, exp, hypot, sign } = Math;

/** Eyes squeezed shut the way a laugh does it: > <. The spare pieces 2 and 3 are the lower strokes. */
function squeezed(on: Stage, x: number, y: number): void {
    for (const i of [0, 1]) {
        const side = i ? 1 : -1;
        for (const down of [-1, 1]) on.put(down < 0 ? i : i + 2, { x: side * 60 + x, y: y + down * 13, w: 21, r: 10, turn: side * down * 0.52 }, 34, 0.6);
    }
    on.melt(10);
}

/** Two strokes to a heart, fat at the top and leaning on each other at the tip. */
function heart(on: Stage, pieces: readonly [number, number], x: number, y: number, size: number, turn = 0): void {
    pieces.forEach((piece, i) => {
        const side = i ? 1 : -1;
        const [dx, dy] = [side * 10.5 * size, 5 * size];
        on.put(piece, { x: x + dx * cos(turn) - dy * sin(turn), y: y + dx * sin(turn) + dy * cos(turn), h: 25 * size, r: 14.5 * size, taper: -0.56, turn: turn + side * 0.44 }, 24, 0.5);
    });
}

/** What he does for a moment, and then is back in his mood. */
export const ACTS = {
    /** The panel opens: he falls in as one drop, splashes flat, and his eyes rise out of it. */
    enter: {
        lasts: 0.95,
        hold: 0.7,
        play(on, t) {
            const [starts, lands] = [0.1, 0.4];
            const after = t - lands;
            if (t < starts) {
                for (let i = 0; i < 9; i++) on.jump(i, { y: -330, r: i < 4 ? 32 : 0 });
                return;
            }
            if (after < 0) for (const i of [0, 1, 2, 3]) on.put(i, { x: i % 2 ? 4 : -4, y: -330 + 385 * ((t - starts) / (lands - starts)) ** 2, r: 32 }, 90, 1);
            else {
                const spread = ease(after / 0.1);
                const rises = after > 0.13;
                for (const i of [0, 1]) {
                    if (rises) on.eyes({ h: 50, r: 27 }, 17, 0.42);
                    else on.put(i, { x: (i ? 58 : -58) * spread, y: 64, w: 12, r: 14 }, 40, 0.7);
                }
                const dry = 1 - ease((after - 0.12) / 0.3);
                for (const i of [2, 3]) on.put(i, { x: (i === 2 ? -38 : 38) * spread, y: 67, w: 44 * spread * dry, r: 15 * dry }, 36, 0.7);
                for (const i of [4, 5, 6, 7]) {
                    const out = [-1, 1, -0.5, 0.5][i - 4];
                    on.put(i, { x: out * (40 + 300 * after), y: 52 - (abs(out) < 1 ? 420 : 270) * after + 900 * after * after, r: 8.5 * clamp((0.4 - after) / 0.14) }, 90, 1);
                }
            }
            if (on.passes(lands)) on.kick(0, 0, 2.4);
            on.melt(28);
        },
    },

    /** A finger holds him down: he is squashed under it and looks up at it. */
    held: {
        play(on) {
            const { x, y } = on.finger;
            on.look(clamp(x / 260, -0.4, 0.4), clamp(y / 200, -0.35, 0.35));
            on.body({ x: x * 0.06, squash: 0.7, lean: clamp(x / 900, -0.12, 0.12) }, 26, 0.6);
            on.eyes({ h: 44, r: 28, lid: -0.16 }, 24, 0.6);
        },
    },
    /** One of his eyes is pulled out like slime, on a string that gets thinner; the other one watches it go. */
    pulled: {
        play(on) {
            const { x, y, fromX } = on.finger;
            const i = fromX > 0 ? 1 : 0;
            const home = { x: i ? 58 : -58, y: 0 };
            const far = hypot(x - home.x, y - home.y) || 1;
            // Like a rubber band: the further, the harder it gives.
            const gives = (165 * (1 - 1 / (1 + far / 165))) / far;
            const [dx, dy] = [(x - home.x) * gives, (y - home.y) * gives];
            const long = hypot(dx, dy);
            const thin = clamp(long / 130);
            const along = (part: number) => ({ x: home.x + dx * part, y: home.y + dy * part });
            on.look(clamp(dx / 260, -0.4, 0.4), clamp(dy / 260, -0.35, 0.35));
            on.body({ x: dx * 0.12, y: dy * 0.1, lean: dx * 0.0008 }, 18, 0.5);
            on.eyes({ h: 52, r: 29 }, 18, 0.5);
            // What stays, the string, and what the finger holds.
            on.put(i, { ...along(0.06), h: 48 - 34 * thin, r: 27 - 6 * thin, turn: dx * 0.0022 }, 30, 0.6);
            on.put(2, { ...along(0.5), w: long / 2, r: 21 - 12 * thin, turn: Math.atan2(dy, dx) }, 40, 0.8);
            on.put(3, { ...along(1), r: 27 - 3 * thin }, 40, 0.7);
            on.melt(30);
        },
    },
    /** Let go: the eye flies home past its place. */
    released: {
        lasts: 0.7,
        play(on, t) {
            on.look(0, 0);
            on.eyes(t < 0.5 ? { h: 51, r: 29 } : OPEN, 19, 0.24);
            on.melt(34);
        },
    },
    /** Stroked: he closes his eyes and leans into it. */
    petted: {
        lasts: 1.1,
        play(on) {
            const { x } = on.finger;
            on.look(0, 0);
            on.body({ x: x * 0.08, lean: clamp(x / 700, -0.16, 0.16), squash: 0.95 + 0.03 * sin(on.clock * 9) }, 9, 0.6);
            on.eyes(SHUT, 20, 0.6);
        },
    },
    /** Poked: he laughs. */
    tickle: {
        lasts: 1.35,
        play(on, t) {
            if (t < 0.62) return squeezed(on, 7 * sin(t * 46) * exp(-1.5 * t), -4 - 6 * abs(sin(t * 15)));
            on.look(0, 0);
            on.eyes({ ...GLAD, y: GLAD.y - 11 * abs(sin((t - 0.62) * 8)) * exp(-3 * (t - 0.62)) }, 24, 0.45);
            on.melt(20);
        },
    },
    /** Poked too often: his eyes go round and drops circle over him. */
    dizzy: {
        lasts: 3,
        play(on, t) {
            const over = ease((t - 2.5) / 0.4);
            on.body({ x: 13 * sin(t * 3.4), lean: 0.13 * sin(t * 3.4 + 0.6) * (1 - over) }, 10, 0.6);
            for (const i of [0, 1]) on.put(i, { x: (i ? 1 : -1) * 62, y: 12, w: 70 * (1 - over), r: 9.5 + 5 * over, bend: 1 / 27, turn: (i ? -1 : 1) * t * 9 }, 24, 0.8);
            for (const i of [2, 3, 4]) {
                const a = t * 4.4 + (i * 2 * PI) / 3;
                on.put(i, { x: 78 * cos(a), y: -74 + 15 * sin(a), r: (8.5 + 3 * sin(a)) * (1 - over) }, 40, 0.8);
            }
            on.melt(10);
        },
    },

    /** Someone thanked him: hearts in his eyes. */
    love: {
        lasts: 2.3,
        hold: 1.3,
        play(on, t) {
            const beat = 1 + 0.13 * abs(sin(t * 6.4)) * exp(-0.4 * t);
            on.body({ y: -5 * abs(sin(t * 6.4)) * exp(-0.4 * t) }, 24, 0.6);
            for (const i of [0, 1]) heart(on, i ? [1, 3] : [0, 2], (i ? 1 : -1) * 60, 0, 1.12 * beat, (i ? 1 : -1) * 0.1);
            const rise = (t - 0.35) / 1.5;
            if (rise > 0) heart(on, [4, 5], (on.luck < 0.5 ? -1 : 1) * (136 + 5 * sin(t * 4)), 20 - 125 * rise, 0.42 * arch(clamp(rise * 0.9 + 0.08)), 0.2 * sin(t * 4));
            on.melt(6);
        },
    },
    /** Someone said hello: a hand comes up beside him and waves. */
    wave: {
        lasts: 2,
        hold: 1.2,
        play(on, t) {
            const out = ease(t / 0.2) * (1 - ease((t - 1.6) / 0.25));
            const swing = 0.08 + 0.34 * sin(t * 13) * out;
            const wrist = { x: 166, y: 56 };
            const along = (far: number, aside = 0) => ({ x: wrist.x + far * sin(swing) + aside * cos(swing), y: wrist.y - far * cos(swing) + aside * sin(swing), turn: swing });
            on.look(0.08 * out, 0);
            on.body({ x: -52 * out, lean: 0.04 * out }, 14, 0.5);
            on.eyes(t < 0.95 ? OPEN : (side) => ({ ...GLAD, x: side * 4 }), 18, 0.45);
            // A palm, four fingers and a thumb.
            on.put(2, { ...along(20 * out), w: 6 * out, h: 6 * out, r: 15.5 * out }, 34, 0.6);
            for (const k of [0, 1, 2, 3]) on.put(3 + k, { ...along([49, 57, 56, 47][k] * out, (-17 + 11.8 * k) * out), h: 14 * out, r: 5.7 * out, turn: swing + 0.08 * (k - 1.5) }, 34, 0.55);
            on.put(7, { ...along(23 * out, -27 * out), h: 8 * out, r: 6 * out, turn: swing - 0.9 }, 34, 0.6);
            on.melt(7);
        },
    },
    /** All right, then: a nod. */
    nod: {
        lasts: 0.95,
        hold: 0.6,
        play(on, t) {
            on.look(0, 0.42 * abs(sin((t * PI) / 0.4)) * (t < 0.8 ? 1 : 0));
            on.eyes({ h: 38, r: 26 }, 20, 0.6);
        },
    },

    /** Woken up: he jumps. */
    startle: {
        lasts: 0.8,
        play(on, t) {
            if (on.passes(0.02)) on.kick(0, -420, -4);
            on.look(0, 0);
            on.eyes(t > 0.42 && t < 0.52 ? { w: 19, r: 8 } : { h: 55, r: 30 }, 34, 0.45);
        },
    },
    /** Nobody came for a while: his lids get heavy, he nods off, and sleeps until something moves. */
    sleep: {
        play(on, t) {
            const yawn = arch((t - 0.2) / 1.5);
            if (t < 1.8) {
                on.look(0, -0.25 * yawn);
                on.body({ squash: 1 + 0.2 * yawn, y: -8 * yawn }, 12, 0.6);
                on.eyes({ y: 6 * yawn, h: OPEN.h * (1 - yawn), w: 19 * yawn, r: 27 - 17 * yawn }, 16, 0.6);
                return;
            }
            // Down, up with a jerk, down again, and gone.
            const heavy = t < 4.6 ? ease((t - 2) / 1.9) * (t < 4.1 ? 1 : 0.25) : ease((t - 4.6) / 1.5);
            const nods = t < 4.6 ? ease((t - 2.9) / 1.1) * (t < 4.1 ? 1 : 0) : ease((t - 5) / 1.2);
            const deep = clamp((t - 6.3) / 0.8);
            const breath = sin((t - 6.3) * 1.5) * deep;
            on.look(0, 0.3 * nods);
            on.body({ y: 7 * deep, squash: 1 - 0.06 * deep + 0.045 * breath, lean: 0.05 * nods }, 7, 0.8);
            if (deep > 0) on.eyes(SHUT, 12, 0.8);
            else on.eyes({ h: OPEN.h - 8 * heavy, r: OPEN.r, lid: 0.72 * heavy }, t > 4.1 && t < 4.4 ? 30 : 10, 0.8);
            // One z after the other rises out of him. Three strokes each.
            if (deep === 1) for (const k of [0, 1]) {
                const at = ((t - 7.1) / 3.4 + k * 0.5) % 1;
                const size = (5 + 11 * at) * ease(at / 0.15) * (1 - ease((at - 0.8) / 0.2));
                const [x, y] = [78 + 34 * at + 9 * sin(at * 9 + k), -36 - 92 * at];
                const born = t - 7.1 > k * 1.7;
                [[0, -1, 1, 0], [0, 0, 1.36, 2.31], [0, 1, 1, 0]].forEach(([dx, dy, half, turn], j) => {
                    const z = { x: x + dx * size, y: y + dy * size, w: half * size * (turn ? 1 : 0.95), r: born ? 0.3 * size : 0, turn };
                    if (at < 0.03) on.jump(2 + k * 3 + j, z);
                    else on.put(2 + k * 3 + j, z, 40, 1);
                });
            }
            on.melt(deep === 1 ? 5 : 26);
        },
    },

    wink: {
        lasts: 1.15,
        play(on, t) {
            const winks = on.luck < 0.5 ? -1 : 1;
            const shut = t > 0.12 && t < 0.72;
            on.look(0, 0);
            on.body({ lean: shut ? 0.1 * winks : 0 }, 12, 0.5);
            on.eyes((side) => (shut ? (side === winks ? { ...GLAD, w: 34 } : { h: 51, r: 28 }) : OPEN), 24, 0.5);
        },
    },
    /** He throws three drops of himself and watches the highest. */
    juggle: {
        lasts: 4.4,
        play(on, t) {
            const [round, stops] = [1.14, 3.6];
            const low = ease(t / 0.3) * (1 - ease((t - stops) / 0.4));
            let highest = { x: 0, y: 99 };
            for (const k of [0, 1, 2]) {
                const thrown = t - 0.25 - (k * round) / 3;
                const throws = Math.floor(thrown / round);
                const at = thrown / round - throws;
                const from = (throws + k) % 2 ? 1 : -1;
                const flies = thrown > 0 && throws * round + 0.25 + (k * round) / 3 < stops;
                const drop = { x: from * (78 - 156 * at), y: 26 - 150 * arch(at) };
                if (flies && drop.y < highest.y) highest = drop;
                if (flies) on.put(2 + k, { ...drop, r: 13.5 }, 60, 1);
            }
            on.look(clamp(highest.x / 190, -0.4, 0.4) * low, -0.34 * low);
            on.eyes({ y: 46 * low, h: OPEN.h - 24 * low, r: OPEN.r - 2 * low }, 16, 0.55);
            on.melt(18);
        },
    },
    /** What are you working on? He leans out towards the page beside the panel, and back. */
    peek: {
        lasts: 3,
        play(on, t) {
            const out = ease(t / 0.4) * (1 - ease((t - 2.3) / 0.45));
            const back = t > 1.35 && t < 1.95;
            on.look(back ? 0.1 : -0.5 * out, back ? 0 : 0.06 * out);
            on.body({ x: -64 * out, y: -8 * out, lean: -0.13 * out }, 11, 0.5);
            on.eyes({ h: OPEN.h + 5 * out, r: OPEN.r + 1.5 * out }, 17, 0.46);
        },
    },
    /** One eye runs down like honey. The other sees it, and it jumps back up. */
    slip: {
        lasts: 3,
        play(on, t) {
            const slips = on.luck < 0.5 ? -1 : 1;
            const down = t < 1.95 ? ease(t / 1.6) ** 1.5 : 0;
            const sees = t > 0.95 && t < 1.95;
            on.look(sees ? 0.3 * slips : 0, sees ? 0.3 : 0);
            // Its top stays where it was, thin; all of it gathers in the drop below.
            const drip = { y: 38 * down, h: 48 + 36 * down, r: 27 - 6 * down, taper: 0.7 * down };
            on.eyes((side) => (side === slips ? { ...drip, x: sees ? -24 * slips : 0, y: drip.y - (sees ? 21 : 0) } : sees ? { h: 51, r: 29 } : OPEN), t < 1.95 ? 13 : 24, t < 1.95 ? 0.7 : 0.26);
            if (on.passes(1.96)) on.kick(-60 * slips, -90, -1.5);
        },
    },
    /** Ah... ah... choo. */
    sneeze: {
        lasts: 3,
        play(on, t) {
            const up = t < 0.75 ? ease(t / 0.4) * 0.5 : t < 1.45 ? 0.5 + 0.5 * ease((t - 0.75) / 0.4) : 0;
            const burst = t - 1.5;
            if (burst < 0) {
                on.look(0, -0.3 * up);
                on.body({ y: -13 * up, squash: 1 + 0.13 * up }, 14, 0.6);
                on.eyes({ h: OPEN.h - 14 * up, r: OPEN.r, lid: -0.6 * up }, 14, 0.6);
                return;
            }
            if (on.passes(1.5)) on.kick(0, 330, 5.2);
            if (burst < 0.42) {
                squeezed(on, 0, 20);
                for (const i of [4, 5, 6, 7]) {
                    const out = [-1, -0.35, 0.35, 1][i - 4];
                    on.put(i, { x: out * (18 + 560 * burst), y: 46 + 330 * burst + 120 * burst * burst, r: 8 * clamp((0.36 - burst) / 0.14) }, 90, 1);
                }
                return;
            }
            // Did anyone see that?
            const looks = burst < 0.75 ? 0 : burst < 1.05 ? -0.36 : burst < 1.35 ? 0.36 : 0;
            on.look(looks, 0.05);
            on.eyes({ h: OPEN.h - 3, r: OPEN.r, lid: burst < 1.35 ? 0.24 : 0 }, 18, 0.5);
        },
    },
    /** Eyes closed, he sways to a song of his own, and notes rise. */
    hum: {
        lasts: 4.6,
        play(on, t) {
            const goes = ease(t / 0.35) * (1 - ease((t - 4.1) / 0.35));
            const beat = t * 4.6;
            on.look(0, 0);
            on.body({ x: 15 * sin(beat / 2) * goes, y: -5 * abs(sin(beat)) * goes, lean: 0.12 * sin(beat / 2) * goes }, 12, 0.6);
            on.eyes(goes > 0.4 ? SHUT : OPEN, 20, 0.6);
            for (const k of [0, 1]) {
                const at = ((t - 0.4) / 2 + k * 0.5) % 1;
                const side = k ? 1 : -1;
                const size = t - 0.4 < k ? 0 : ease(at / 0.15) * (1 - ease((at - 0.75) / 0.25)) * goes;
                const [x, y] = [side * (100 + 13 * sin(at * 8)), 14 - 118 * at];
                // A note: its head, its stem, its flag.
                const parts = [{ x, y, w: 2.5 * size, r: 8.5 * size, turn: -0.3 }, { x: x + 9 * size, y: y - 17 * size, h: 15 * size, r: 2.6 * size }, { x: x + 14 * size, y: y - 29 * size, w: 5 * size, r: 2.9 * size, turn: 0.6 }];
                parts.forEach((part, j) => (at < 0.03 ? on.jump(2 + k * 3 + j, { ...part, r: 0 }) : on.put(2 + k * 3 + j, part, 40, 1)));
            }
            on.melt(7);
        },
    },
    /** One eye jumps over the other. */
    leapfrog: {
        lasts: 1.7,
        play(on, t) {
            const jumps = on.luck < 0.5 ? 0 : 1;
            const side = jumps ? 1 : -1;
            const way = clamp((t - 0.34) / 0.52);
            on.look(0, 0);
            if (way < 1) {
                const crouch = ease(t / 0.3) * (t < 0.34 ? 1 : 0);
                const over = { x: side * (58 - 116 * way), y: 20 * crouch - 132 * arch(way), h: 48 - 24 * crouch - 26 * arch(way), r: 27 + 4 * crouch };
                on.put(jumps, { ...over, turn: -side * PI * ease(way) }, 46, 0.8);
                // The other one ducks and slides over to the free place.
                const duck = arch(clamp((t - 0.3) / 0.6));
                on.put(1 - jumps, { x: -side * (58 - 116 * ease((way - 0.25) / 0.7)), y: 26 * duck, h: 48 - 24 * duck, r: 27 + 3 * duck }, 30, 0.7);
            } else {
                if (on.passes(0.86)) {
                    on.swapEyes();
                    on.kick(0, 0, 2.6);
                }
                on.eyes(OPEN, 24, 0.4);
            }
            on.melt(16);
        },
    },
} as const satisfies Record<string, Move>;
export type Act = keyof typeof ACTS;

/** What he does to pass the time. */
export const PLAY = ["wink", "juggle", "peek", "slip", "sneeze", "hum", "leapfrog"] as const satisfies Act[];

/** Towards or away from him: for how a push is felt. */
export const pushFrom = (x: number) => -sign(x) * Math.min(1, abs(x) / 60);
