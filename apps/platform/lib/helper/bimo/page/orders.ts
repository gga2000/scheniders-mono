/**
 * What Bimo does about the orders. Each of these answers something that really
 * happened on the page: life.ts starts them, components/helper/page tells it.
 */
import { arch, clamp, ease } from "../stage";
import type { Doing, PageBimo } from "./bimo";
import { BORED, CALMLY, FIRMLY, GLADLY, HOPEFULLY, magnified, SADLY, STARRY, TICKED } from "./looks";
import { roomOver, springs } from "./plays";
import { ring, stroke, TALL } from "./rig";
import { toneAt } from "./tunes";
import type { Room } from "./world";

const { sin, cos, PI, abs, floor, min, max } = Math;

/** Which side of him is freer, for something that goes that way. */
const freer = (b: PageBimo): -1 | 1 => (b.ledge && b.ledge.right - b.rig.x > b.rig.x - b.ledge.left ? 1 : -1);

/** A new order: up goes his flag on it. */
function* plants(b: PageBimo): Doing {
    const { rig, face } = b;
    const way = freer(b);
    const side = way > 0 ? 1 : 0;
    const at = rig.x + way * 23;
    const foot = rig.y;
    const flag = (up: number, high = 43, waves = 1, clock = b.clock) => {
        const [low, top] = [foot - up, foot - up - high];
        rig.prop(0, stroke(at, low, at, top, 0.95), 0.6);
        // Cloth in the wind: two halves that bend against each other.
        const wind = sin(clock * 8.5) * waves;
        for (const half of [0, 1]) rig.prop(1 + half, { x: at + way * (5 + 8.4 * half), y: top + 6.4 + (half ? 1.5 : 0.7) * sin(clock * 8.5 - 1.2 * half) * waves, w: 4.4, h: 4.6, r: 1.1, bend: (half ? -0.05 : 0.05) * wind, turn: way * 0.07 * wind }, 1.4);
        rig.mark(0, { x: at + way * 9.4, y: top + 6.6 + 1 * sin(clock * 8.5 - 0.6) * waves, h: 3, r: 0.8, star: 1 });
    };
    // Out of the ground of himself: he pulls it up over his head, and down it goes.
    rig.legs.to(1);
    face.lookAt(0.2 * way, -0.1, 0.5);
    yield* b.crouch(0.45);
    const room = roomOver(b);
    const [up, high] = [clamp(room - 48, 3, 16), clamp(room - 46, 1, 14)];
    yield* springs(b, up, (part) => {
        const lifts = high * ease(part * 2.2) * (1 - ease((part - 0.6) / 0.4));
        flag(lifts, 20 + 23 * ease(part * 1.8), 0.4);
        rig.reach(side, at - way * 1.5, foot - lifts - 22, 0.01);
    });
    b.say("new");
    rig.splash(2, 130, b.luck(), { x: at, y: foot - 2 });
    face.wear(GLADLY);
    rig.lift.to(1);
    yield* b.over(2.4, (part, t) => {
        flag(0, 43 + 1.5 * arch(t / 0.2));
        rig.reach(side, at - way * 1.5, foot - 21, 0.02);
        rig.lean.to(way * 0.07);
        // Here, look: his other hand points down at the order, again and again.
        const points = part > 0.12 && part < 0.72;
        if (points) b.hold(side ? 0 : 1, 16 + 2 * sin(t * 13), -13 - 4 * max(0, sin(t * 13)), 0.03);
        rig.hop.to(points ? -2.6 * abs(sin(t * 6.5)) : 0, 34, 0.7);
        if (part > 0.8) face.wear(null);
    });
    yield* b.over(0.26, (part) => {
        flag(0, 43 * (1 - 0.7 * ease(part)), 1 - part);
        rig.reach(side, at - way * 1.5, foot - 21, 0.02);
    });
    yield* b.wait(0.2);
}

/** Confirmed: a jump, a stamp with both feet, and a tick in his eyes. One right after the other, he gets more and more into it. */
export function* stamps(b: PageBimo, series = 1): Doing {
    const { rig, face } = b;
    const room = clamp(roomOver(b) - 47, 3, 40);
    const up = min(room, 7 + 7 * series);
    const turns = series % 4 === 3 && room > 22;
    yield* b.crouch(0.3 + 0.06 * min(5, series));
    yield* springs(b, up, (part) => {
        if (turns) {
            const tucks = part > 0.12 && part < 0.86;
            rig.legs.to(tucks ? 0 : 1, 40, 0.9);
            rig.lean.to(0);
            rig.spin = (rig.way * 2 * PI) * ease((part - 0.05) / 0.9);
        }
        if (series > 1) for (const side of [0, 1] as const) b.hold(side, 19, 8 + 14 * arch(part), 0.02);
        if (part > 0.45) face.wear(TICKED);
    }, 1800);
    // Each of a series sounds a step higher.
    b.say("confirmed", toneAt(min(5, series - 1)));
    rig.tall.speed -= 110;
    rig.splash(min(6, 1 + series), 150 + 26 * min(6, series), b.luck());
    face.wear(series > 4 ? STARRY : TICKED);
    rig.lift.to(1);
    yield* b.wait(0.85);
    face.wear(GLADLY);
    yield* b.over(0.75, (part, t) => rig.hop.to(-3 * abs(sin(t * 8.4)) * (1 - part), 34, 0.7));
}

/** On its way: a little truck out of him, a pat on its back, and off it drives along the edge. */
function* sends(b: PageBimo): Doing {
    const { rig, face, ledge } = b;
    if (!ledge) return;
    const way = freer(b);
    const side = way > 0 ? 1 : 0;
    const start = rig.x + way * 40;
    const far = min(270, abs((way > 0 ? ledge.right : ledge.left) - start) - 24);
    const truck = (x: number, grown = 1, shakes = 0) => {
        const y = rig.y - abs(shakes);
        const g = grown;
        rig.prop(0, { x: x - way * 5 * g, y: y - 11.4 * g, w: 8.2 * g, h: 5 * g, r: 1.9 * g }, 0.5);
        rig.prop(1, { x: x + way * 9.8 * g, y: y - 8.6 * g, w: 3 * g, h: 2.6 * g, r: 1.8 * g }, 0.9);
        for (const [i, at] of [-7.6, 8.8].entries()) rig.prop(2 + i, { x: x + way * at * g, y: rig.y - 2.7 * g, r: 2.7 * g }, 0.3);
        rig.mark(0, { x: x + way * 11 * g, y: y - 9.8 * g, w: 1.5 * g, h: 0.7 * g, r: 0.8 * g });
        // The knot of the parcel in it.
        rig.mark(1, { x: x - way * 5 * g, y: y - 11.4 * g, h: 4.6 * g, r: 0.7 * g });
    };
    rig.legs.to(1);
    rig.lift.to(1);
    face.lookAt(0.5 * way, 0.2, 1);
    yield* b.over(0.36, (part, t) => rig.sway.to(2 * part * sin(t * 60), 60, 0.6));
    rig.tall.speed -= 140;
    yield* b.over(0.4, (part) => {
        truck(rig.x + way * (16 + 24 * ease(part)), ease(part * 1.25));
        b.hold(side, 18 + 6 * part, -2, 0.03);
    });
    // The engine starts.
    yield* b.over(0.75, (part, t) => {
        truck(start, 1, 0.9 * sin(t * 50) * ease(part * 3));
        const pats = max(0, sin(part * 3 * 2 * PI));
        rig.reach(side, start - way * 17, rig.y - 21 + 6 * pats, 0.02);
        rig.lean.to(way * 0.08);
        b.lookTo(start, rig.y - 10, 0.3);
    });
    face.wear(GLADLY);
    const reach = clamp(roomOver(b) - 31, 14, 24);
    b.say("sent");
    // And there it goes, smaller and smaller.
    yield* b.over(1.25, (part, t) => {
        const x = start + way * far * part ** 1.9;
        truck(x, 1 - 0.95 * ease((part - 0.72) / 0.28), 0.8 * sin(t * 46));
        if (part < 0.7 && floor(t * 9) !== floor((t - 1 / 60) * 9)) rig.splash(1, 34, 0.3, { x: x - way * 15, y: rig.y - 3 });
        b.lookTo(x, rig.y - 10, 0.3);
        rig.lean.to(-way * 0.03);
        b.hold(side ? 0 : 1, 17 + 6 * sin(t * 15), reach, 0.03);
        rig.hop.to(-2 * abs(sin(t * 7.5)), 34, 0.7);
    });
    for (const i of [0, 1, 2, 3]) rig.prop(i, { r: 0 }, 1);
    for (const i of [0, 1]) rig.mark(i, { r: 0 });
    face.wear(null);
    yield* b.wait(0.4);
}

/** Paid: a slot opens in his head, and the coins go in, one after the other. */
function* collects(b: PageBimo): Doing {
    const { rig, face } = b;
    const { x } = rig;
    const top = () => rig.y + rig.hop.at - 7.5 * rig.lift.at - rig.height;
    const high = clamp(roomOver(b) - 5, 46, 78);
    face.lookAt(0, -0.1, 0.7);
    face.wear(HOPEFULLY);
    const slot = (open: number) => rig.mark(0, { x: x + 0.6, y: top() + 3.4, w: 5 * open, r: 0.95 * min(1, 3 * open) });
    yield* b.over(0.3, (part) => slot(ease(part)));
    for (const i of [0, 1, 2]) {
        const from = rig.y - high;
        const falls = 0.36;
        yield* b.over(falls, (part, t) => {
            slot(1);
            const y = from + (top() + 2 - from) * part ** 1.8;
            // It turns while it falls: a disc, an edge, a disc.
            const flat = max(1.1, 6 * abs(cos(t * 15 + i)));
            rig.prop(0, { x, y, h: 6 - flat, r: flat }, 0.6);
            rig.mark(1, { x, y, h: 1.9, r: 0.8 * ease((flat - 2) / 2.4) });
            rig.size.to(1 + 0.05 * i, 16, 0.5);
        });
        rig.prop(0, { x, y: top() + 4, r: 0 }, 1);
        rig.mark(1, { r: 0 });
        b.say("coin", toneAt(i));
        rig.tall.speed -= 150 + 30 * i;
        rig.hop.speed += 40;
        face.wear(GLADLY);
        face.lookAt(0, 0, 2);
        yield* b.over(0.14, () => slot(1));
        rig.size.to(1.05 + 0.05 * i, 18, 0.4);
    }
    // He feels rich.
    b.say("paid");
    yield* b.over(1.15, (part, t) => {
        slot(1 - ease(part * 4));
        rig.lift.to(1);
        rig.legs.to(1);
        rig.size.to(1.15 - 0.15 * ease((part - 0.6) / 0.4), 14, 0.6);
        rig.sway.to(3 * sin(t * 9) * (1 - part), 24, 0.6);
        const pats = 2.5 * sin(t * 16);
        for (const side of [0, 1] as const) b.hold(side, 13, -2 + (side ? pats : -pats), 0.03);
    });
}

/** An order less: he melts, one tear, and then he shakes it off. */
function* mourns(b: PageBimo): Doing {
    const { rig, face } = b;
    b.say("lost");
    face.wear(SADLY);
    face.lookAt(0, 0.34, 2.2);
    rig.legs.to(0, 12, 0.9);
    rig.lift.to(0, 12, 0.9);
    yield* b.over(1.5, (part) => {
        rig.tall.to(TALL * (1 - 0.48 * ease(part * 1.2)), 9, 0.9);
        if (part < 0.42) return;
        // Down his cheek, and off him.
        const falls = ease((part - 0.42) / 0.5);
        const { x, y } = rig.middle;
        rig.mark(0, { x: x + 8 + 3 * falls, y: y - 1 + (rig.y - y - 1) * falls, h: 1.2 * falls, r: 1.5 * ease((part - 0.42) / 0.12) });
    });
    yield* b.wait(0.35);
    // Like a dog out of the water.
    rig.tall.to(TALL * 1.05, 20, 0.5);
    rig.lift.to(1);
    rig.legs.to(1);
    face.wear(CALMLY);
    yield* b.over(0.62, (part, t) => {
        const wild = arch(part * 0.9 + 0.05);
        rig.sway.to(7 * sin(t * 44) * wild, 70, 0.6);
        rig.lean.to(0.12 * sin(t * 44 + 1) * wild, 60, 0.6);
        if (floor(t * 8) !== floor((t - 1 / 60) * 8)) {
            const { x, y } = rig.middle;
            rig.splash(4, 190, b.luck(), { x, y, round: 15 });
        }
    });
    rig.sway.to(0);
    rig.lean.to(0);
    face.wear(null);
    face.go("nod");
    yield* b.wait(0.9);
}

/** Nobody picks up: a phone at his ear, it rings and rings, and he puts it down. */
function* phones(b: PageBimo): Doing {
    const { rig, face } = b;
    const way = b.luck() < 0.5 ? -1 : 1;
    const side = way > 0 ? 1 : 0;
    const phone = (near: number, shakes = 0) => {
        const { x, y } = rig.middle;
        const at = { x: x + way * (24 - 3 * near) + shakes, y: y - 5 * near + 4 * (1 - near) };
        const tilt = way * (0.16 + 0.5 * (1 - near));
        const end = (up: number) => ({ x: at.x + up * 9 * sin(tilt) - way * 2.4, y: at.y - up * 9 * cos(tilt) });
        rig.prop(0, { ...at, w: 13.5, r: 1.9, bend: 0.05, turn: tilt + (way * PI) / 2 }, 1);
        for (const [i, up] of [-1, 1].entries()) rig.prop(1 + i, { ...end(up), w: 1, h: 1.6, r: 2.2, turn: tilt }, 1.4);
        rig.reach(side, at.x + way * 1, at.y + 3, 0.02);
    };
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.over(0.36, (part) => phone(ease(part)));
    // Ring, ring.
    b.say("unanswered");
    for (const ring of [0, 1, 2]) {
        yield* b.over(0.72, (part, t) => {
            const rings = part < 0.55 ? 1.1 * sin(t * 95) : 0;
            phone(1, rings);
            rig.lean.to(way * 0.09);
            face.lookAt(ring === 1 ? 0.5 * -way : 0.2 * way, ring === 1 ? -0.28 : -0.1, 0.3);
            if (ring === 2) face.wear(BORED);
            // One foot is tapping.
            rig.hop.to(-0.8 * abs(sin(t * 8.7)), 40, 0.8);
        });
    }
    yield* b.over(0.3, (part) => phone(1 - ease(part)));
    rig.lean.to(0);
    face.wear(null);
    yield* shrugs(b);
}

/** Who knows? Both hands up. */
export function* shrugs(b: PageBimo): Doing {
    const { rig, face } = b;
    const way = b.luck() < 0.5 ? -1 : 1;
    face.lookAt(0, 0, 1.6);
    rig.legs.to(1);
    yield* b.over(1.2, (part) => {
        const up = ease(part / 0.16) * (1 - ease((part - 0.78) / 0.22));
        rig.lift.to(1);
        rig.tall.to(TALL * (1 - 0.07 * up), 22, 0.5);
        rig.lean.to(way * 0.13 * up, 18, 0.5);
        for (const side of [0, 1] as const) b.hold(side, 18 + 7 * up, -8 + 17 * up, 0.03);
        if (up > 0.4) face.wear(BORED);
    });
    face.wear(null);
    yield* b.wait(0.2);
}

/** This one waits too long: he looks at his watch, taps his foot, and shows it to you. */
function* waits(b: PageBimo): Doing {
    const { rig, face } = b;
    const way = b.luck() < 0.5 ? -1 : 1;
    const side = way > 0 ? 1 : 0;
    rig.legs.to(1);
    rig.lift.to(1);
    const watch = (up: number, clock: number) => {
        const { x, y } = rig.middle;
        const at = { x: x + way * (26 + 1 * up), y: y + 9 - 13 * up };
        rig.reach(side, at.x + way * 3, at.y, 0.03);
        rig.prop(0, { ...at, r: 5.6 * up }, 1.2);
        rig.mark(0, { ...ring(at.x, at.y, 3.9 * up, 0.55 * up) });
        rig.mark(1, stroke(at.x, at.y, at.x + 2.7 * up * sin(clock * 3), at.y - 2.7 * up * cos(clock * 3), 0.5 * up));
    };
    yield* b.over(0.3, (part) => watch(ease(part), 0));
    for (const looks of [0, 1]) {
        yield* b.over(1.25, (_, t) => {
            watch(1, t + looks * 1.25);
            face.wear(looks ? BORED : null);
            face.lookAt(looks ? 0 : 0.55 * way, looks ? 0 : 0.1, 0.3);
            // The foot on the other side taps.
            rig.dangle = (foot) => ({ x: foot * 6.2 + (foot === -way ? foot * 1.5 : 0), y: foot === -way ? -3.4 * max(0, sin(t * 15)) : 0 });
            rig.sway.to(-way * 1.2);
        });
    }
    rig.dangle = null;
    face.wear(FIRMLY);
    // This one, down here.
    yield* b.over(0.95, (part, t) => {
        watch(1 - ease(part * 3), 2.5 + t);
        b.hold(side ? 0 : 1, 15, -14 - 4 * max(0, sin(t * 14)), 0.03);
        face.lookAt(0, part < 0.55 ? 0.42 : 0, 0.3);
    });
    face.wear(null);
    yield* b.wait(0.2);
}

/** He looks for it with you: a glass before his eye, to and fro over the edge, for as long as you type. */
export function* searches(b: PageBimo): Doing {
    const { rig, face, ledge } = b;
    if (!ledge) return;
    const x0 = rig.x;
    rig.legs.to(1);
    rig.lift.to(1);
    for (let t = 0; ; t += 1 / 60) {
        const way = cos(t * 1.3) > 0 ? 1 : -1;
        const { x, y } = rig.middle;
        const out = ease(t / 0.3);
        rig.way = way;
        rig.x = clamp(x0 + 20 * sin(t * 1.3) * out, ledge.left + 30, ledge.right - 30);
        const glass = { x: x + way * 9.5, y: y - 3 + 1.4 * sin(t * 5) };
        const [round, side] = [9.6 * out, way > 0 ? 1 : 0] as const;
        // Its rim is bright where it is before him.
        rig.mark(2, ring(glass.x, glass.y, round, 0.9 * out));
        rig.prop(0, stroke(glass.x + way * round * 0.75, glass.y + round * 0.75, glass.x + way * (round * 0.75 + 11 * out), glass.y + round * 0.75 + 10 * out, 1.7 * out), 1);
        rig.reach(side, glass.x + way * (round * 0.75 + 7), glass.y + round * 0.75 + 6, 0.03);
        face.wear(magnified(way));
        face.lookAt(0.32 * way, 0.22 + 0.1 * sin(t * 2.2), 0.2);
        rig.lean.to(way * 0.09);
        yield;
    }
}

/** The new ones are all done: he dances, and it rains drops of him. */
function* finishes(b: PageBimo): Doing {
    const { rig, face } = b;
    const x = rig.x;
    const beat = 0.3;
    const reach = clamp(roomOver(b) - 29, 16, 24);
    face.wear(STARRY);
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.crouch(0.5);
    yield* springs(b, clamp(roomOver(b) - 48, 4, 34), () => {
        for (const side of [0, 1] as const) b.hold(side, 18, reach, 0.02);
    });
    rig.splash(6, 330, b.luck());
    b.say("cleared");
    face.wear(GLADLY);
    yield* b.over(beat * 12, (part, t) => {
        const at = t / beat;
        const count = floor(at);
        const way = count % 2 ? 1 : -1;
        const goes = ease(t / 0.2) * (1 - ease((part - 0.92) / 0.08));
        rig.legs.to(1);
        rig.lift.to(1);
        rig.tall.to(TALL * (0.86 + 0.22 * sin((at % 1) * PI)), 32, 0.55);
        rig.x = x + 9 * sin(at * PI * 0.5) * goes;
        rig.lean.to(way * 0.2 * goes, 22, 0.55);
        // Both arms up, this way and that way, and every fourth beat a turn of his hands.
        const up = floor(count / 4) % 2 === 0;
        for (const side of [0, 1] as const) {
            if (up) b.hold(side, 16 + 5 * way * (side ? 1 : -1), reach, 0.03);
            else b.hold(side, 20 + 4 * cos(t * 16 + side * PI), 8 + 6 * sin(t * 16 + side * PI), 0.02);
        }
    });
    face.wear(STARRY);
    yield* b.crouch(0.6);
    yield* springs(b, clamp(roomOver(b) - 48, 4, 34), (part) => {
        rig.legs.to(part > 0.12 && part < 0.86 ? 0 : 1, 40, 0.9);
        rig.lean.to(0);
        rig.spin = 2 * PI * ease((part - 0.05) / 0.9);
    }, 1250);
    rig.splash(6, 380, b.luck());
    rig.lift.to(1);
    yield* b.over(0.9, (part) => {
        for (const side of [0, 1] as const) b.hold(side, 19, reach * (1 - ease((part - 0.75) / 0.25)), 0.03);
    });
}

/** What he does about it, and the free room each takes around his feet: left, right, over the edge, under it. */
export const ANSWERS = {
    plants: { play: plants, needs: [44, 44, 48, 0] },
    stamps: { play: stamps, needs: [28, 28, 48, 0] },
    sends: { play: sends, needs: [60, 60, 48, 0] },
    collects: { play: collects, needs: [28, 28, 50, 0] },
    mourns: { play: mourns, needs: [34, 34, 48, 0] },
    phones: { play: phones, needs: [40, 40, 48, 0] },
    shrugs: { play: shrugs, needs: [30, 30, 48, 0] },
    waits: { play: waits, needs: [38, 38, 48, 0] },
    searches: { play: searches, needs: [54, 54, 48, 0] },
    finishes: { play: finishes, needs: [38, 38, 48, 0] },
} as const satisfies Record<string, { play: (b: PageBimo) => Doing; needs: Room }>;
export type AnswerName = keyof typeof ANSWERS;
