/** How Bimo gets from one edge of the page to another. Each way is a Doing (bimo.ts). */
import { arch, clamp, ease } from "../stage";
import type { Doing, PageBimo } from "./bimo";
import { stroke, TALL } from "./rig";
import { closest, gapOver, headroom, isClear, ledgeUnder, spots, type Hop, type Ledge, type Place } from "./world";

const { sin, cos, PI, abs, min, max, sqrt } = Math;

/** How far from the line he slides down along it. */
const AROUND = 23;

/** His ways down and up in front of everything, and the room each of them takes: to his left, to his right, and over the upper edge. */
const DOWN = {
    drips: [30, 30, 46],
    drops: [28, 28, 66],
    floatsDown: [34, 50, 92],
} as const;
const UP = {
    slings: [27, 27, 78],
    jumps: [27, 27, 72],
    floatsUp: [40, 40, 78],
} as const;
const fits = (b: PageBimo, x: number, upper: Ledge, lower: Ledge, [left, right, over]: readonly [number, number, number]) => isClear(b.world, { left: x - left, right: x + right, top: upper.top - over, bottom: lower.top });

/** Over a gap to the next box. */
export function* hops(b: PageBimo, to: Place): Doing {
    yield* b.crouch(0.55, to.x > b.rig.x ? 1 : -1);
    yield* b.leap(to, over(b, to, 26));
    yield* b.wait(0.16);
}

/** A look over the edge, a little hop, and down. He splashes. */
export function* drops(b: PageBimo, to: Place): Doing {
    const { rig, face } = b;
    face.lookAt(0.1 * rig.way, 0.42, 0.7);
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.wait(0.12);
    rig.lean.to(0.1 * rig.way);
    yield* b.wait(0.32);
    yield* b.crouch(0.45);
    yield* b.leap(to, b.ledge ? over(b, { ledge: b.ledge, x: rig.x }, 20) : 20);
    face.do("startle");
    yield* b.wait(0.42);
}

/** Like honey: he spreads on the edge, and pours down from it. */
export function* drips(b: PageBimo, to: Place): Doing {
    const { rig, face } = b;
    face.lookAt(0, 0.4, 2.2);
    rig.legs.to(0, 18, 0.9);
    rig.lift.to(0, 18, 0.8);
    rig.tall.to(15, 9, 0.75);
    yield* b.wait(0.42);
    b.leaveGround();
    yield* pours(b, to);
}

/** Out of his button at the top of the page, down to the edge under it. */
export function* comesOut(b: PageBimo, from: { x: number; y: number }, to: Place): Doing {
    const { rig, face } = b;
    b.appear(from.x, from.y);
    rig.tall.set(12);
    rig.hidden.set(1);
    rig.hidden.to(0, 9, 1);
    face.lookAt(0, 0.4, 2);
    yield* pours(b, to);
}

/**
 * He hangs over an edge in one long drop, the string gets thinner and thinner,
 * and he falls. What stayed on the edge follows and lands on his head.
 */
function* pours(b: PageBimo, to: Place): Doing {
    const { rig, face } = b;
    const [x, top, bottom] = [rig.x, rig.y, to.ledge.top];
    const long = min(96, (bottom - top) * 0.62);
    const anchor = (part: number, r: number) => rig.prop(0, { x, y: top + 1 + part, w: 13 * r, r: 5.2 * r + 1.2 }, 10);
    // The drop comes down slowly, then not so slowly.
    yield* b.over(1.25, (part) => {
        const fell = 26 * ease(part * 1.5) + (long - 26) * part ** 2.6;
        rig.y = top + 6 + fell;
        rig.tall.to(TALL * (0.62 + 0.5 * ease(part * 1.4)), 12, 0.8);
        rig.lift.to(0);
        rig.sway.to(1.4 * sin(part * 9));
        const thin = 9 * (1 - part) ** 1.7 + 1.1;
        const head = rig.y - rig.height + 6;
        anchor(0, 1 - 0.55 * ease(part));
        if (head > top + 2) rig.prop(1, stroke(x, top + 1, x + rig.sway.at, head, thin), 10);
        if (part > 0.55) face.lookAt(0, -0.42, 0.3);
    });
    // Snap.
    rig.tall.speed -= 160;
    rig.vy = 90;
    const fallsFrom = rig.y;
    const rest = { y: top + 1, vy: 0 };
    const G = 2000;
    const takes = (sqrt(rig.vy ** 2 + 2 * G * (bottom - fallsFrom)) - rig.vy) / G;
    const start = rig.vy;
    yield* b.over(takes, (part, t) => {
        rig.y = fallsFrom + start * t + (G * t * t) / 2;
        rig.vy = start + G * t;
        rig.legs.to(1);
        rig.tall.to(TALL * 1.12, 20, 0.6);
        rig.prop(0, { x, y: rest.y + 7 * ease(part), h: 5 * ease(part), r: 4.2, taper: 0.4 * ease(part) }, 5);
        if (part < 0.35) rig.prop(1, stroke(x, top, x, top + 24 * (1 - part / 0.35), 1), 4);
    });
    const ledge = ledgeUnder(b.world, x, bottom - 12) ?? to.ledge;
    b.land({ ledge, x });
    // The last of him.
    const late = 0.3;
    const from = top + 8;
    const falls = sqrt((2 * (bottom - TALL - from)) / G);
    yield* b.over(late, () => rig.prop(0, { x, y: from, h: 5, r: 4.2, taper: 0.4 }, 5));
    face.lookAt(0, -0.45, 0.5);
    yield* b.over(falls, (_, t) => rig.prop(0, { x, y: from + (G * t * t) / 2, h: 3, r: 4.2, taper: 0.4 }, 5));
    rig.tall.speed -= 190;
    rig.splash(3, 170, b.luck());
    face.do("startle");
    yield* b.wait(0.7);
}

/** A line from the top of a card to its bottom. `side`: where there is room for him beside it, 0 all around it. */
export type Pole = { x: number; side: -1 | 0 | 1 };

/** Both hands on the line between two columns, and down along it: round and round, or on its free side. */
export function* slides(b: PageBimo, to: Place, { x: pole, side: only }: Pole = { x: b.rig.x, side: 0 }): Doing {
    const { rig, face } = b;
    const [top, bottom] = [rig.y, to.ledge.top];
    // Beside it, on the side he came from.
    const side = only || (rig.x < pole ? -1 : 1);
    yield* b.walk(pole + side * AROUND);
    const holds = (low = 0) => {
        for (const hand of [0, 1] as const) rig.reach(hand, pole, rig.y - 33 + hand * 9 + low, 0.02);
    };
    face.lookAt(-side * 0.5, 0.36, 0.6);
    yield* b.over(0.3, () => holds());
    const hop = b.ledge ? over(b, { ledge: b.ledge, x: rig.x }, 13) - 4 : 9;
    yield* b.crouch(0.35);
    b.leaveGround();
    rig.legs.to(1);
    const far = bottom - 3 - top;
    let turn = side > 0 ? 0 : PI;
    yield* b.over(0.42 + far / 230, (part, t) => {
        // A small hop onto it, then down, slower at the end.
        const down = clamp((part - 0.1) / 0.9);
        rig.y = top - hop * arch(part * 3.4) + far * (down < 0.8 ? 0.88 * (down / 0.8) ** 1.45 : 0.88 + 0.12 * ease((down - 0.8) / 0.2));
        turn += only ? 0 : (0.05 + 0.13 * arch(part * 0.9)) * 1.05;
        const out = cos(turn) * (only ? 1 - 0.12 * arch(part * 2) : 1);
        rig.x = pole + AROUND * out;
        rig.lift.to(0.7);
        rig.tall.to(TALL * 1.08, 22, 0.6);
        rig.lean.to(0.2 * out, 24, 0.8);
        // He looks where the turn takes him, or down.
        face.lookAt(only ? 0.3 * out : -0.62 * sin(turn + 0.6), only ? 0.4 : 0.16, 0.2);
        rig.dangle = (foot) => ({ x: foot * 3.4 + 6 * out, y: 1 + foot * 2 + 1.6 * sin(t * 13 + foot) });
        holds();
    });
    rig.dangle = null;
    rig.vy = 200;
    b.land({ ledge: to.ledge, x: rig.x });
    yield* b.wait(0.3);
}

/** An umbrella made of himself: down he sails, from side to side. */
export function* floatsDown(b: PageBimo, to: Place): Doing {
    const { rig, face } = b;
    const [x, top, bottom] = [rig.x, rig.y, to.ledge.top];
    face.lookAt(0.2, -0.4, 0.5);
    const umbrella = (open: number, tilt: number) => {
        const [hx, hy] = [rig.x + 14 + 26 * sin(tilt), rig.y - 62 * ease(open * 1.6) - 6];
        rig.reach(1, rig.x + 15, rig.y - 25, 0.02);
        rig.prop(0, stroke(rig.x + 15, rig.y - 24, hx, hy + 4, 1.1), 2);
        // The dome opens from a closed one.
        rig.prop(1, { x: hx, y: hy + 3 * open, w: 4 + 21 * open, h: 2.2 * open, r: 2.6, bend: 0.012 + 0.036 * open, turn: tilt }, 3);
    };
    yield* b.over(0.34, (part) => {
        rig.legs.to(1);
        rig.lift.to(1);
        umbrella(0.25 * part, 0);
    });
    yield* b.over(0.16, (part) => umbrella(0.25 + 0.75 * ease(part), 0));
    yield* b.crouch(0.3);
    b.leaveGround();
    rig.tall.speed += 160;
    const far = bottom - top;
    const seconds = 0.5 + far / 74;
    let wide = 0;
    yield* b.over(seconds, (part, t) => {
        // Up a little first: the wind takes him.
        const up = 18 * arch(min(1, t / 0.7) * 0.5) * (1 - ease((t - 0.35) / 0.8));
        rig.y = top + far * clamp((part - 0.1) / 0.9) ** 1.12 - up;
        const swing = sin(t * 3.1);
        wide = ease(t / 0.8) * (1 - ease((part - 0.82) / 0.18));
        rig.x = x + 10 * swing * wide;
        rig.lean.to(-0.2 * cos(t * 3.1) * wide, 12, 0.7);
        rig.lift.to(0.9);
        rig.legs.to(1);
        rig.tall.to(TALL * 1.05);
        rig.dangle = (side) => ({ x: side * 4.5 - 6 * cos(t * 3.1) * wide, y: 2 + side * 1.5 * sin(t * 5) });
        face.lookAt(0.45 * swing, 0.22, 0.3);
        umbrella(1, -0.24 * cos(t * 3.1) * wide);
    });
    rig.dangle = null;
    rig.vy = 90;
    b.land({ ledge: to.ledge, x: rig.x });
    rig.lift.to(1);
    yield* b.over(0.22, (part) => umbrella(1 - 0.9 * ease(part), 0));
    yield* b.wait(0.2);
}

/** Down deep, he shakes, and shoots up. */
export function* jumps(b: PageBimo, to: Place): Doing {
    const { rig, face } = b;
    face.lookAt(0, -0.45, 0.8);
    yield* b.wait(0.22);
    yield* b.crouch(0.6);
    // Deeper, and he trembles.
    yield* b.over(0.3, (part, t) => {
        rig.tall.to(TALL * (0.5 - 0.12 * part), 24, 0.7);
        rig.hop.to(0);
        rig.sway.to(1.6 * part * sin(t * 90), 60, 0.6);
    });
    rig.sway.to(0);
    rig.splash(4, 190, b.luck());
    yield* b.leap(to, over(b, to, 26));
    yield* b.wait(0.36);
}

/** Up the line between two columns, pull by pull. Halfway he slips, and holds on. */
export function* climbs(b: PageBimo, to: Place, { x: pole, side }: Pole): Doing {
    const { rig, face } = b;
    const at = side || (rig.x < pole ? -1 : 1);
    yield* b.walk(pole + at * AROUND);
    const [x, bottom, edge] = [rig.x, rig.y, to.ledge.top];
    face.lookAt(-0.35 * at, -0.45, 0.8);
    yield* b.wait(0.2);
    // One hand over the other, one foot against the line.
    const grips = [bottom - 36, bottom - 23];
    const holds = () => {
        for (const hand of [0, 1] as const) rig.reach(hand, pole, grips[hand], 0.02);
        rig.dangle = (foot) => (foot === at ? { x: at * 5, y: 4 } : { x: -at * 17, y: -1 });
        rig.legs.to(1);
    };
    yield* b.crouch(0.3);
    b.leaveGround();
    const high = bottom - (edge + 26);
    const pulls = max(3, Math.round(high / 27));
    const slips = Math.floor(pulls / 2);
    for (let i = 0; i < pulls; i++) {
        const [low, next] = [rig.y, bottom - (high * (i + 1)) / pulls];
        // He gets long and takes hold higher up, and then the rest of him comes after.
        yield* b.over(0.17, (part) => {
            grips[i % 2] = low - 23 - 34 * ease(part);
            holds();
            rig.tall.to(TALL * 1.16, 24, 0.6);
            rig.lift.to(0.5);
            rig.lean.to(-at * 0.06);
        });
        yield* b.over(0.2, (part) => {
            grips[1 - (i % 2)] = low - 36 - 14 * ease(part);
            rig.y = low + (next - low) * ease(part);
            holds();
            rig.tall.to(TALL * 0.88, 24, 0.5);
            face.lookAt(-0.3 * at, -0.42, 0.3);
        });
        if (i !== slips) continue;
        face.do("startle");
        const slid = grips.map((grip) => grip + 16);
        yield* b.over(0.3, (part) => {
            rig.y = next + 16 * ease(part * 1.3);
            for (const hand of [0, 1]) grips[hand] = slid[hand] - 16 * (1 - ease(part * 1.3));
            holds();
            rig.tall.to(TALL * 1.12, 26, 0.5);
        });
        yield* b.over(0.32, holds);
    }
    rig.dangle = null;
    rig.x = x;
    rig.vy = -150;
    const up = over(b, to, 10) / 2;
    rig.tall.speed += 40 * up;
    const from = rig.y;
    yield* b.over(0.16, (part) => {
        rig.y = from + (edge - up - from) * part;
        b.fly();
    });
    yield* b.leap(to, up);
    face.lookAt(0, 0.1, 0.8);
    // That was a lot of line.
    yield* b.over(0.8, (part, t) => rig.tall.to(TALL * (0.9 + 0.07 * sin(t * 15) * (1 - part)), 24, 0.6));
}

/** A sticky hand flies up to the edge, he gets longer and longer, and lets go of the ground. */
export function* slings(b: PageBimo, to: Place): Doing {
    const { rig, face } = b;
    const side = rig.way > 0 ? 1 : 0;
    const out = rig.way * 9;
    const edge = to.ledge.top;
    face.lookAt(0.2 * rig.way, -0.45, 1.3);
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.wait(0.18);
    // He winds up.
    yield* b.over(0.26, (_, t) => rig.reach(side, rig.x + rig.way * 24 + 9 * cos(t * 26), rig.y - 26 + 9 * sin(t * 26), 0.02));
    const from = rig.y - 26;
    yield* b.over(0.15, (part) => {
        rig.reach(side, rig.x + out + rig.way * 12 * (1 - part), from + (edge - 2 - from) * ease(part), 0);
        rig.tall.to(TALL * 1.08);
    });
    const hand = { x: rig.x + out, y: edge - 1 };
    const holds = () => {
        rig.reach(side, hand.x, hand.y, 0);
        rig.prop(0, { ...hand, w: 4, r: 2.6 }, 6);
    };
    // Does it hold? Two pulls.
    yield* b.over(0.42, (part) => {
        holds();
        const pulls = abs(sin(part * 2 * PI));
        rig.tall.to(TALL * (1.05 + 0.22 * pulls), 26, 0.6);
        rig.lift.to(1 - 0.4 * pulls);
    });
    yield* b.over(0.14, () => {
        holds();
        rig.tall.to(TALL * 0.72, 30, 0.7);
        rig.lift.to(0.2);
    });
    // Up he goes, faster and faster, over the edge and onto it.
    const y0 = rig.y;
    const over = edge - 30;
    b.leaveGround();
    rig.tall.speed += 300;
    yield* b.over(0.3, (part) => {
        const before = rig.y;
        rig.y = y0 + (over - y0) * (part ** 1.7 * 0.86 + 0.14 * ease(part));
        rig.vy = (rig.y - before) * 60;
        if (rig.y > edge + 8) holds();
        b.fly();
    });
    rig.vy = -150;
    yield* b.leap(to, 4);
    yield* b.wait(0.3);
}

/** A deep breath, and he is a balloon. */
export function* floatsUp(b: PageBimo, to: Place): Doing {
    const { rig, face } = b;
    const [x, top, edge] = [rig.x, rig.y, to.ledge.top];
    face.lookAt(0, -0.3, 0.8);
    for (const size of [1.12, 1.24, 1.36]) {
        rig.size.to(size, 20, 0.45);
        rig.tall.to(TALL * 1.02);
        rig.legs.to(1);
        rig.lift.to(0.6);
        rig.tall.speed += 60;
        yield* b.wait(0.2);
    }
    b.leaveGround();
    const far = top - (edge - 14);
    yield* b.over(0.7 + far / 105, (part, t) => {
        rig.y = top - far * (part < 0.9 ? 0.94 * ease(part / 0.9) : 0.94 + 0.06 * ease((part - 0.9) / 0.1));
        rig.x = x + 5 * sin(t * 2.3) * ease(t);
        rig.vy = 0;
        rig.lean.to(0.09 * sin(t * 2.3 + 0.8), 10, 0.7);
        rig.dangle = (side) => ({ x: side * 5 - 3 * cos(t * 2.3), y: 5 + 2 * sin(t * 7 + side * 1.4) });
        for (const side of [0, 1] as const) {
            const { x: mx, y: my } = rig.middle;
            rig.reach(side, mx + (side ? 1 : -1) * 31, my + 2 + 5 * sin(t * 9 + side * PI), 0.04);
        }
        face.lookAt(0.3 * sin(t * 1.9), part < 0.6 ? 0.36 : -0.2, 0.3);
    });
    rig.dangle = null;
    // Out goes the air.
    rig.size.to(1, 26, 0.5);
    rig.tall.speed -= 120;
    yield* b.leap(to, 5);
    yield* b.wait(0.3);
}

/** What sinks behind a card, or into the gap under it, comes out again somewhere else. */
function* sinks(b: PageBimo): Doing {
    const { rig, face } = b;
    const top = rig.y;
    face.lookAt(0, 0.4, 0.8);
    rig.legs.to(0, 18, 0.9);
    rig.lift.to(0, 18, 0.8);
    rig.tall.to(TALL * 0.8, 12, 0.7);
    yield* b.wait(0.16);
    b.leaveGround();
    rig.to = top;
    yield* b.over(0.5, (part) => {
        rig.y = top + 44 * part ** 1.6;
        rig.tall.to(TALL * (0.8 - 0.1 * part), 12, 0.8);
        rig.sway.to(2 * sin(part * 14));
    });
}
/** Behind it he comes up again: his eyes first. */
function* rises(b: PageBimo, to: Place, peeks: boolean): Doing {
    const { rig, face } = b;
    const top = to.ledge.top;
    rig.put(to.x, top + 44);
    rig.to = top;
    rig.from = -Infinity;
    for (const [spring, at] of [[rig.tall, TALL], [rig.legs, 0], [rig.lift, 0], [rig.sway, 0], [rig.lean, 0], [rig.hidden, 0], [rig.size, 1]] as const) spring.set(at);
    rig.grounded = false;
    if (peeks && isClear(b.world, { left: to.x - 32, right: to.x + 32, top: top - 40, bottom: top })) {
        // Only his eyes over the edge, and his two paws.
        const fingers = () => {
            for (const side of [0, 1] as const) rig.prop(side, { x: to.x + (side ? 1 : -1) * 26.5, y: top - 0.6, w: 1.2, r: 3.7 }, 0.6);
        };
        yield* b.over(0.3, (part) => {
            rig.y = top + 44 - 31 * ease(part);
            if (part > 0.5) fingers();
        });
        for (const way of [-1, 1]) {
            face.lookAt(0.6 * way, -0.05, 0.6);
            yield* b.over(0.5, fingers);
        }
        face.lookAt(0, 0, 0.6);
        yield* b.over(0.18, (part) => {
            fingers();
            rig.y = top + 13 + 12 * ease(part);
        });
    }
    const from = rig.y;
    // As far up as there is room over the edge.
    const up = over(b, to, 16);
    yield* b.over(0.2, (part) => {
        rig.y = from + (top - up - from) * part;
        rig.vy = -160;
        rig.tall.to(TALL * (up > 12 ? 1.2 : 1), 24, 0.6);
    });
    rig.to = Infinity;
    yield* b.leap(to, min(5, up / 3));
    yield* b.wait(0.25);
}
/** From nowhere: up from behind an edge, his eyes first when he `peeks`, or as a puddle out of the `gap` under the box above it. */
export function* comesUp(b: PageBimo, to: Place, gap: number | null = null, peeks = true): Doing {
    if (gap !== null) return yield* wells(b, to, gap);
    b.appear(to.x, to.ledge.top + 44);
    yield* rises(b, to, peeks);
}
/** Out of the gap under a box as a puddle, and up out of the puddle. */
function* wells(b: PageBimo, to: Place, gap: number): Doing {
    const { rig, face } = b;
    b.stand(to);
    b.onTheWay = true;
    rig.from = gap;
    for (const [spring, at] of [[rig.tall, 9], [rig.legs, 0], [rig.lift, 0], [rig.sway, 0], [rig.lean, 0], [rig.hidden, 1], [rig.size, 0.1]] as const) spring.set(at);
    rig.hidden.to(1);
    yield* b.over(0.42, (part) => {
        rig.size.to(0.1 + 0.9 * ease(part), 30, 0.9);
        rig.tall.to(8, 20, 0.9);
        runs(b, gap, 0, ease(part * 4), 3.4 * (1 - part));
    });
    rig.from = -Infinity;
    rig.hidden.to(0);
    face.lookAt(0, -0.3, 0.5);
    rig.tall.to(TALL, 17, 0.3);
    b.onTheWay = false;
    yield* b.wait(0.5);
}
/** Flat into the gap under the box above him, and in. */
function* seeps(b: PageBimo, gap: number): Doing {
    const { rig } = b;
    rig.legs.to(0, 18, 0.9);
    rig.lift.to(0, 18, 0.8);
    rig.tall.to(8, 13, 0.85);
    rig.hidden.to(1, 16, 0.9);
    yield* b.wait(0.4);
    b.onTheWay = true;
    rig.from = gap;
    yield* b.over(0.3, (part) => {
        rig.size.to(1 - 0.94 * ease(part), 34, 0.9);
        runs(b, gap, 1 - ease(part * 4), 1, 3.4 * ease(part * 2));
    });
    b.leaveGround();
}
/** In a wide gap: what runs from the box down into the puddle, or up again. `from` and `to`: parts of the way down. */
function runs({ rig }: PageBimo, gap: number, from: number, to: number, thick: number): void {
    const far = rig.y - 3 - gap;
    if (far > 13) rig.prop(0, stroke(rig.x, gap + far * from, rig.x, gap + far * to, thick), 2);
}

/** Behind the boxes: he sinks behind the edge he is on, or seeps into the gap over it, and comes out where he wants to be. */
export function* behind(b: PageBimo, to: Place): Doing {
    const from = b.ledge;
    if (!from) return;
    const goesDown = to.ledge.top > from.top;
    const gap = goesDown ? null : gapOver(b.world, from, b.rig.x);
    yield* gap === null ? sinks(b) : seeps(b, gap);
    b.out = false;
    yield* b.wait(0.3 + 0.2 * b.luck());
    yield* comesUp(b, to, goesDown ? gapOver(b.world, to.ledge, to.x) : null, b.luck() < 0.6);
}

/** Up from behind the card he is on, without having gone anywhere: he hides, and looks who is there. */
export function* hides(b: PageBimo): Doing {
    const ledge = b.ledge;
    if (!ledge) return;
    const x = b.rig.x;
    yield* sinks(b);
    b.out = false;
    yield* b.wait(0.5);
    b.out = true;
    const now = b.world.ledges.find(({ id }) => id === ledge.id);
    if (!now) return b.vanish();
    yield* rises(b, { ledge: now, x }, true);
}

/** Down deep, and up and away over the top of the page. */
export function* leaves(b: PageBimo): Doing {
    const { rig, face } = b;
    face.lookAt(0, -0.42, 1);
    if (b.ledge) yield* b.crouch(0.8);
    b.leaveGround();
    rig.tall.speed += 420;
    const from = rig.y;
    while (rig.y > b.world.view.top - 90 && rig.y > from - 1200) {
        rig.vy = max(-2600, rig.vy - (rig.vy === 0 ? 900 : 9000 / 60));
        rig.y += rig.vy / 60;
        b.fly();
        yield;
    }
    b.vanish();
}

/** He draws his legs in and rolls. */
export function* rolls(b: PageBimo, to: number): Doing {
    const { rig, face } = b;
    const from = rig.x;
    const far = to - from;
    const way = far > 0 ? 1 : -1;
    rig.way = way;
    yield* b.crouch(0.5, -way);
    rig.legs.to(0, 26, 0.9);
    rig.lift.to(0.2, 22, 0.8);
    const round = 34 * PI;
    // Whole turns, so that he ends on his feet.
    const turns = max(1, Math.round(abs(far) / round));
    face.lookAt(0, 0, 2);
    yield* b.over(0.35 + abs(far) / 210, (part) => {
        const gone = part < 0.75 ? 0.86 * (part / 0.75) ** 1.35 : 0.86 + 0.14 * ease((part - 0.75) / 0.25);
        rig.x = from + far * gone;
        rig.spin = way * turns * 2 * PI * gone;
        rig.tall.to(TALL * 0.98);
    });
    rig.spin = 0;
    rig.sway.speed += way * 70;
    // The world still turns.
    face.do("dizzy");
    yield* b.wait(1);
}

/** A board of himself: two pushes, and along the edge he rides, with a jump on the way where there is room for one. */
export function* skates(b: PageBimo, to: number): Doing {
    const { rig, face } = b;
    const from = rig.x;
    const far = to - from;
    const way = far > 0 ? 1 : -1;
    const deck = 7.4;
    rig.way = way;
    // What is over him on the whole way says how high he gets on it.
    const room = b.ledge ? headroom(b.world, b.ledge, min(from, to) - 30, max(from, to) + 30) : 0;
    const hop = clamp(room - 54, 0, 13);
    const board = (x: number, up: number, tilt: number, grown = 1) => {
        const at = (along: number, over: number) => ({ x: x + grown * (along * cos(tilt) + over * sin(tilt)), y: rig.y - up - 6 + grown * (along * sin(tilt) - over * cos(tilt)) });
        rig.prop(0, { ...at(0, 0), w: 11 * grown, r: 1.35 * grown, turn: tilt }, 0.8);
        for (const [i, end] of [-1, 1].entries()) {
            const [low, high, wheel] = [at(end * 11, 0), at(end * 16.5, 2.6), at(end * 8, -3.7)];
            rig.prop(1 + i, stroke(low.x, low.y, high.x, high.y, 1.35 * grown), 0.8);
            rig.prop(3 + i, { ...wheel, r: 2.3 * grown }, 0.5);
        }
    };
    const stands = (up: number, foot = 0) => {
        rig.legs.to(1);
        rig.lift.to(0.6);
        rig.hop.set(-deck - up);
        rig.dangle = (side) => ({ x: side * 7.5 - (side === -way ? foot * way * 9 : 0), y: side === -way && foot > 0 ? -deck * (1 - foot) : -deck - up });
    };
    // It drops out of him, and he hops on.
    face.lookAt(0.3 * way, 0.3, 0.6);
    yield* b.crouch(0.4);
    rig.tall.speed += 13 * hop;
    yield* b.over(0.34, (part) => {
        board(from, 0, 0, ease(part * 1.6));
        rig.hop.set(-deck * ease(part) - hop * arch(part));
        rig.dangle = (side) => ({ x: side * 7, y: -deck * ease(part) - hop * arch(part) * 0.9 });
        rig.legs.to(1);
    });
    rig.tall.speed -= 90;
    const pace = (part: number) => (0.5 * ease(part / 0.12) + 0.5 * ease((part - 0.17) / 0.12)) * (1 - ease((part - 0.8) / 0.2));
    const seconds = 0.75 + abs(far) / 225;
    const ticks = Math.round(seconds * 60);
    let all = 0;
    for (let i = 1; i <= ticks; i++) all += pace(i / ticks);
    const pops = room > 66 && abs(far) > 150;
    let gone = 0;
    yield* b.over(seconds, (part, t) => {
        gone += pace(part);
        rig.x = from + far * min(1, gone / all);
        const pushes = arch(part / 0.12) + arch((part - 0.17) / 0.12);
        const air = pops ? clamp((part - 0.46) / 0.17) : 0;
        const up = 13 * arch(air);
        const brakes = ease((part - 0.82) / 0.1) * (1 - ease((part - 0.95) / 0.05));
        const tilt = -way * (0.42 * arch(air * 1.6) + 0.2 * brakes);
        board(rig.x, up, tilt);
        stands(up, pushes);
        const ducks = pops && part > 0.38 && part < 0.46;
        rig.tall.to(TALL * (ducks ? 0.66 : air > 0 && air < 1 ? 1.02 : 0.86), 20, 0.5);
        rig.lean.to(way * (0.2 * clamp(pace(part)) + 0.1 * pushes - 0.42 * brakes), 14, 0.6);
        // His arms keep him up.
        const wobble = 3 * sin(t * 7);
        b.hold(0, 21, 5 + wobble + 9 * up / 13, 0.05);
        b.hold(1, 21, 5 - wobble + 9 * up / 13, 0.05);
        face.lookAt(0.5 * way, 0.02, 0.2);
    });
    // Off it, and it is part of him again.
    rig.dangle = null;
    rig.lean.to(0);
    rig.hop.to(0, 24, 0.7);
    rig.tall.to(TALL);
    rig.sway.speed += way * 60;
    yield* b.wait(0.35);
}

/** To an edge he can get to, step by step. Each time in another way. */
export function* goes(b: PageBimo, way: readonly Hop[], x: number | null, hurry = false): Doing {
    for (const { how, from, to } of way) {
        yield* b.walk(from, { speed: hurry ? 190 : 58 });
        const ledge = b.world.ledges.find(({ id }) => id === to.ledge.id);
        if (!b.ledge || !ledge) return;
        const place = { ledge, x: to.x };
        if (how === "hop") yield* hops(b, place);
        else if (how === "behind") yield* behind(b, place);
        else yield* vertical(b, place, how, hurry);
    }
    if (x !== null && b.ledge) yield* b.walk(closest(spots(b.world, b.ledge), x) ?? b.rig.x, { speed: hurry ? 190 : 58 });
}

/** What he goes to a line between two columns for, and how much more he likes it than the other ways. */
const POLE = { near: 260, room: [46, 46, 50], likes: 0.5 } as const;
/** The nearest line on the upper card that he can slide down, or climb. */
function poleNear(b: PageBimo, upper: Ledge, lower: Ledge): Pole | null {
    const [left, right, over] = POLE.room;
    const poles = (upper.poles ?? [])
        .filter((x) => abs(x - b.rig.x) < POLE.near)
        .sort((one, other) => abs(one - b.rig.x) - abs(other - b.rig.x))
        .flatMap((x): Pole[] => {
            const [onLeft, onRight] = [fits(b, x, upper, lower, [left, -1, over]), fits(b, x, upper, lower, [-1, right, over])];
            return onLeft && onRight ? [{ x, side: 0 }] : onLeft ? [{ x, side: -1 }] : onRight ? [{ x, side: 1 }] : [];
        });
    return poles[0] ?? null;
}

/** Up or down in front of everything: one of the ways that fit there. */
function* vertical(b: PageBimo, to: Place, how: "down" | "up", hurry: boolean): Doing {
    const from = b.ledge;
    if (!from) return;
    const pole = hurry || b.luck() > POLE.likes ? null : poleNear(b, ...(how === "down" ? ([from, to.ledge] as const) : ([to.ledge, from] as const)));
    if (pole) {
        yield* how === "down" ? slides(b, to, pole) : climbs(b, { ledge: to.ledge, x: pole.x + (pole.side || (b.rig.x < pole.x ? -1 : 1)) * AROUND }, pole);
        return;
    }
    if (how === "down") {
        const picks = hurry ? "drops" : one(b, (Object.keys(DOWN) as (keyof typeof DOWN)[]).filter((way) => fits(b, b.rig.x, from, to.ledge, DOWN[way])));
        if (picks === "floatsDown") yield* floatsDown(b, to);
        else if (picks === "drips") yield* drips(b, to);
        else yield* drops(b, to);
        return;
    }
    const can = (Object.keys(UP) as (keyof typeof UP)[]).filter((way) => fits(b, b.rig.x, to.ledge, from, UP[way]));
    const picks = hurry ? "jumps" : one(b, can);
    if (picks === "slings") yield* slings(b, to);
    else if (picks === "floatsUp") yield* floatsUp(b, to);
    else yield* jumps(b, to);
}
const one = <T>(b: PageBimo, of: readonly T[]): T | undefined => of[Math.floor(b.luck() * of.length)];
/** How high over an edge he may jump without touching what is above it. */
const over = (b: PageBimo, { ledge, x }: Place, most: number) => clamp(headroom(b.world, ledge, x - 20, x + 20) - 47, 4, most);
