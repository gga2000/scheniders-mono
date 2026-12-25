/**
 * What Bimo does on a page when nobody needs him. Each play is a Doing
 * (bimo.ts) that stays around the spot where it starts; `needs` says how much
 * free room it takes there, so that he never covers anything while he plays.
 */
import { arch, clamp, ease } from "../stage";
import type { Doing, PageBimo } from "./bimo";
import { AMAZED, BORED, CALMLY, FIRMLY, drowsy, GLADLY, STARRY, STRAINED, TICKLED } from "./looks";
import { bow, ring, stroke, TALL } from "./rig";
import { hides } from "./ways";
import { headroom, type Room } from "./world";

const { sin, cos, PI, abs, floor, min, max, sqrt } = Math;

/** Something that falls: so many pixels after `t` seconds. */
const fell = (t: number, pull = 1500) => (pull * t * t) / 2;
/** A flight from one point to another, `up` pixels over the straight line. */
const flight = (part: number, x1: number, y1: number, x2: number, y2: number, up: number) => ({ x: x1 + (x2 - x1) * part, y: y1 + (y2 - y1) * part - up * arch(part) });

/** On the spot, off the ground and back, `up` pixels high. `each` runs on the way. */
export function* springs(b: PageBimo, up: number, each: (part: number) => void = () => {}, pull = 1500): Doing {
    const { rig, ledge } = b;
    if (!ledge) return;
    const [x, top] = [rig.x, rig.y];
    const lift = sqrt(2 * pull * up);
    b.leaveGround();
    rig.tall.speed += lift * 0.6;
    yield* b.over((2 * lift) / pull, (part, t) => {
        rig.y = top - lift * t + fell(t, pull);
        rig.vy = pull * t - lift;
        b.fly();
        each(part);
    });
    const now = b.still(ledge);
    if (now) b.land({ ledge: now, x });
    else yield* b.fall();
}

/** A note of a tune, out of three pieces of him. */
function note(b: PageBimo, first: number, x: number, y: number, grown: number, turn: number): void {
    const at = (dx: number, dy: number) => ({ x: x + grown * (dx * cos(turn) - dy * sin(turn)), y: y + grown * (dx * sin(turn) + dy * cos(turn)) });
    const [low, high, end] = [at(2.4, -0.6), at(2.4, -11), at(6.4, -7.6)];
    b.rig.prop(first, { x, y, w: 1 * grown, r: 2.1 * grown, turn: turn - 0.35 }, 0.4);
    b.rig.prop(first + 1, stroke(low.x, low.y, high.x, high.y, 0.65 * grown), 0.4);
    b.rig.prop(first + 2, stroke(high.x, high.y, end.x, end.y, 0.85 * grown), 0.4);
}

/** He sits down on the edge, his feet over it, and hums. */
function* dangles(b: PageBimo): Doing {
    const { rig, face } = b;
    yield* b.crouch(0.25);
    face.lookAt(0, 0.05, 1.2);
    const aside = b.luck() < 0.5 ? -1 : 1;
    const sings = 2.7;
    yield* b.over(6.4, (_, t) => {
        const beat = t * 4.3;
        rig.legs.to(1);
        rig.lift.to(0);
        rig.tall.to(TALL * 0.98);
        rig.dangle = (foot) => ({ x: foot * 6 + 2.4 * sin(beat + foot), y: 8 - 1.7 * abs(cos(beat + foot)) });
        rig.sway.to((t > sings ? 3 : 1.8) * sin(beat / 2));
        if (t > 1.4 && t < 2.6) face.lookAt(0.55 * aside, 0.32, 0.3);
        if (t < sings) return;
        face.wear(CALMLY);
        // Two notes in turn, out of his cheek and up beside his head.
        for (const i of [0, 1]) {
            const at = (t - sings) / 1.5 - i * 0.5;
            const part = at - floor(at);
            if (at < 0 || floor(at) > 1) continue;
            const grown = ease(part / 0.22) * (1 - ease((part - 0.7) / 0.3));
            note(b, 3 * i, rig.x + aside * (19 + 9 * part) + 2 * sin(part * 7), rig.y - 15 - 20 * part, grown, 0.2 * sin(part * 8 + i));
        }
    });
}

/** A rod and a line made of himself, and what bites is a small one of him. */
function* fishes(b: PageBimo): Doing {
    const { rig, face } = b;
    const [x, y] = [rig.x, rig.y];
    const bites = 2.9 + 0.8 * b.luck();
    const deep = 34;
    const seat = (t: number) => {
        rig.legs.to(1);
        rig.lift.to(0);
        rig.dangle = (foot) => ({ x: foot * 6 + 1.6 * sin(t * 2.6 + foot), y: 7.5 - abs(sin(t * 2.6 + foot)) });
    };
    const rod = (tip: { x: number; y: number }, long: number, grown = 1) => {
        const hand = { x: x + 17, y: y - 15 };
        rig.reach(1, hand.x, hand.y, 0.03);
        rig.prop(0, stroke(hand.x - 3, hand.y + 3, hand.x + (tip.x - hand.x) * grown, hand.y + (tip.y - hand.y) * grown, 1.3), 2);
        if (long > 0) rig.prop(1, stroke(tip.x, tip.y, tip.x, tip.y + long, 0.5), 0.6);
    };
    yield* b.crouch(0.2);
    yield* b.over(0.4, (part, t) => {
        seat(t);
        rod({ x: x + 36 - 22 * part, y: y - 42 }, 0, ease(part));
    });
    // Out it goes.
    yield* b.over(0.4, (part, t) => {
        seat(t);
        const throws = ease(part * 1.4);
        rod({ x: x + 14 + 25 * throws, y: y - 42 + 5 * throws }, (37 + deep) * ease((part - 0.35) / 0.65));
        if (part > 0.35) rig.prop(2, { x: x + 39, y: y + deep * ease((part - 0.35) / 0.65) - 37 * (1 - ease((part - 0.35) / 0.65)), r: 2.4 }, 1);
    });
    yield* b.over(bites, (part, t) => {
        seat(t);
        const tugs = part > 0.86 ? 5 * abs(sin((part - 0.86) * 44)) : 0;
        rod({ x: x + 39, y: y - 37 + tugs * 0.7 }, 37 + deep);
        rig.prop(2, { x: x + 39, y: y + deep + 1.2 * sin(t * 2.4) + tugs, r: 2.4 }, 1);
        if (tugs > 0) {
            face.wear(AMAZED);
            face.lookAt(0.5, 0.4, 0.3);
        } else if (part < 0.4) face.lookAt(0.5, 0.38, 0.3);
        else if (part < 0.62) face.lookAt(0, 0, 0.3);
        else {
            face.wear(BORED);
            face.lookAt(0.4, 0.34, 0.3);
        }
    });
    // Up with it, over his head, and in.
    rig.tall.speed += 130;
    face.wear(AMAZED);
    rig.prop(2, { x: x + 39, y: y + deep, r: 0 }, 1);
    yield* b.over(0.62, (part, t) => {
        seat(t);
        const pulls = ease(part * 3);
        const tip = { x: x + 39 - 14 * pulls, y: y - 37 - 14 * pulls };
        rod(tip, 0);
        const at = flight(part, x + 39, y + deep, x, y - 36, 34);
        // It hangs on the line until it is over his head.
        if (part < 0.55) rig.prop(1, stroke(tip.x, tip.y, at.x, at.y, 0.5), 0.6);
        small(b, at.x, at.y, part * 3);
        b.lookTo(at.x, at.y, 0.3);
    });
    yield* gulps(b);
}

/** A small one of him: a drop with two eyes. */
function small(b: PageBimo, x: number, y: number, turn = 0, looks: { x: number; y: number } = { x: 0, y: 0 }): void {
    b.rig.prop(3, { x, y, h: 1, r: 5.6, turn }, 3);
    for (const side of [0, 1]) {
        const aside = (side ? 1.9 : -1.9) + looks.x;
        const down = -1 + looks.y;
        b.rig.mark(side, { x: x + aside * cos(turn) - down * sin(turn), y: y + aside * sin(turn) + down * cos(turn), h: 1.1, r: 0.85, turn });
    }
}
/** What was out of him is back in, and he feels it. */
function* gulps(b: PageBimo): Doing {
    const { rig, face } = b;
    rig.tall.speed -= 230;
    rig.splash(2, 130, b.luck());
    face.wear(GLADLY);
    yield* b.wait(1.1);
}

/** Three drops of himself, always one in the air. */
function* juggles(b: PageBimo): Doing {
    const { rig, face } = b;
    const high = clamp(roomOver(b) - 42, 22, 46);
    const [round, goes] = [0.96, 5.4];
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.wait(0.25);
    yield* b.over(goes, (_, t) => {
        const { x, y } = rig.middle;
        let top = { x, y: y + 9 };
        const lifts = [0, 0];
        for (const k of [0, 1, 2]) {
            const thrown = t - 0.15 - (k * round) / 3;
            const throws = floor(thrown / round);
            const at = thrown / round - throws;
            if (thrown < 0 || throws * round + (k * round) / 3 > goes - round) continue;
            const from = (throws + k) % 2 ? 1 : -1;
            const ball = { x: x + from * (20 - 40 * at), y: y - 6 - high * arch(at) };
            rig.prop(k, { ...ball, r: 4 }, 3);
            if (ball.y < top.y) top = ball;
            // A hand goes up with what it throws and gives way to what it catches.
            if (at < 0.16) lifts[from > 0 ? 1 : 0] += 5 * sin((at / 0.16) * PI);
            if (at > 0.88) lifts[from > 0 ? 0 : 1] -= 4 * sin(((at - 0.88) / 0.12) * PI);
        }
        for (const side of [0, 1] as const) b.hold(side, 20, 2 + lifts[side], 0.02);
        b.lookTo(top.x, top.y, 0.2);
        rig.sway.to(1.5 * sin((t * 2 * PI) / round));
        rig.hop.to(-1.4 * abs(sin((t * 1.5 * PI) / round)));
    });
    face.wear(GLADLY);
    yield* b.wait(0.8);
}

/** A rope of himself goes round him, and he jumps over it. */
function* skips(b: PageBimo): Doing {
    const { rig, face } = b;
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.wait(0.2);
    // Slow at first, then fast, and it ends over his head.
    let turn = PI;
    const rounds = 9;
    const goal = PI + rounds * 2 * PI;
    for (let t = 0; turn < goal; t += 1 / 60) {
        const fast = t < 1.2 ? 5 + 5.4 * ease(t / 1.2) : turn > PI * 11 ? 15 : 10.4;
        turn = min(goal, turn + fast / 60);
        // 1 when the rope is on the ground, -1 when it is over his head.
        const low = cos(turn);
        const jump = 11 * max(0, low + 0.12) ** 0.9;
        rig.hop.set(-jump);
        rig.dangle = (foot) => ({ x: foot * 5.2, y: -jump * 0.86 });
        rig.tall.to(TALL * (low > 0.5 ? 1.08 : 0.94), 26, 0.5);
        const { x } = rig;
        const hands = rig.y - 22 - jump * 0.5;
        const rise = low > 0 ? -(rig.y - 1 - hands) * low : -30 * low;
        for (const side of [0, 1] as const) rig.reach(side, x + (side ? 25 : -25), hands + 3 * sin(turn), 0.02);
        rig.prop(0, bow(x, hands + 3 * sin(turn), 25, rise, 1), 1.2);
        face.lookAt(0, 0.05 - 0.05 * low, 0.2);
        if (turn > PI * 8) face.wear(GLADLY);
        yield;
    }
    rig.dangle = null;
    rig.hop.to(0);
    yield* b.wait(0.7);
}

/** A drop of him stays up: on his head, on his head, and once he has to run for it. */
function* keepsUp(b: PageBimo): Doing {
    const { rig, face } = b;
    const x0 = rig.x;
    const pull = 700;
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.wait(0.2);
    const head = () => rig.y + rig.hop.at - 7.5 * rig.lift.at - rig.height - 4.4;
    // Where it comes down, and after how long.
    const way = b.luck() < 0.5 ? -1 : 1;
    const plays = [[0, 0.5], [3, 0.52], [-3, 0.56], [24 * way, 0.68], [24 * way, 0.46], [24 * way, 0.34], [24 * way, 0.22]] as const;
    let [from, y] = [x0, head()];
    for (const [aside, takes] of plays) {
        const to = x0 + aside;
        rig.tall.speed += 120;
        const lift = (pull * takes) / 2;
        const start = rig.x;
        rig.way = to > start ? 1 : -1;
        yield* b.over(takes, (part, t) => {
            const ball = { x: from + (to - from) * part, y: y - lift * t + fell(t, pull) };
            rig.x = start + (to - start) * ease(part * 1.15);
            rig.prop(0, { ...ball, r: 4.4 }, 1.5);
            b.lookTo(ball.x, ball.y - 14, 0.2);
            rig.sway.to(clamp((ball.x - rig.x) * 0.3, -5, 5));
        });
        rig.tall.speed -= 150;
        [from, y] = [to, head()];
    }
    // It lies on his head, he balances it, and it sinks in.
    face.wear(CALMLY);
    yield* b.over(1.1, (part, t) => {
        const lean = 0.13 * sin(t * 6) * (1 - part);
        rig.lean.to(lean, 20, 0.6);
        rig.prop(0, { x: rig.x + 44 * lean, y: head() + 8 * ease((part - 0.6) / 0.4), r: 4.4 }, 1.5 + 5 * part);
    });
    yield* gulps(b);
}

/** Up and down like a ball, every time higher, and then flat as a cake. */
function* bounces(b: PageBimo): Doing {
    const { rig, face } = b;
    const most = clamp(roomOver(b) - 50, 10, 58);
    face.wear(GLADLY);
    for (const part of [0.18, 0.36, 0.62, 1]) {
        rig.legs.to(0);
        yield* b.crouch(0.35 + 0.35 * part);
        yield* springs(b, most * part, () => {
            rig.legs.to(0);
            rig.lift.to(0.2);
        });
    }
    rig.tall.speed -= 260;
    rig.splash(6, 260, b.luck());
    rig.tall.to(9, 24, 0.8);
    rig.lift.to(0);
    face.wear(null);
    yield* b.wait(0.75);
    rig.tall.to(TALL, 17, 0.26);
    face.do("startle");
    yield* b.wait(0.9);
}

/** At the very end of the edge: he waves his arms and only just keeps his feet. */
function* teeters(b: PageBimo): Doing {
    const { rig, face, ledge } = b;
    if (!ledge) return;
    const way = ledge.right - rig.x < rig.x - ledge.left ? 1 : -1;
    const end = rig.x;
    face.lookAt(0.45 * way, 0.42, 1);
    yield* b.wait(0.45);
    face.wear(AMAZED);
    yield* b.over(1.7, (part, t) => {
        // Further and further out, and at the last moment back.
        const out = 0.1 + 0.34 * ease(part * 1.15) + 0.12 * sin(t * 10);
        rig.legs.to(1);
        rig.lift.to(1);
        rig.lean.to(way * out, 20, 0.6);
        rig.sway.to(way * 4 * part);
        for (const side of [0, 1] as const) {
            const round = t * 21 * way + side * PI;
            b.hold(side, 23 + 6 * cos(round), 8 + 13 * sin(round), 0.02);
        }
    });
    rig.lean.to(-way * 0.2, 22, 0.5);
    face.wear(null);
    yield* b.walk(end - way * 30, { back: true, speed: 90 });
    // Phew: a hand over his forehead, and a drop flies.
    const wipes = way > 0 ? 0 : 1;
    face.wear(CALMLY);
    rig.lift.to(1);
    yield* b.over(0.62, (part) => b.hold(wipes, 14 - 26 * ease(part * 1.2), 15 + 3 * arch(part), 0.03));
    const { x, y } = rig.middle;
    rig.splash(1, 210, 0.4, { x: x + (wipes ? -12 : 12), y: y - 16 });
    rig.tall.to(TALL * 0.9);
    yield* b.wait(0.7);
}

/** He sees you, and an arm goes up. */
export function* waves(b: PageBimo): Doing {
    const { rig, face } = b;
    const side = b.luck() < 0.5 ? 0 : 1;
    const way = side ? 1 : -1;
    face.lookAt(0, 0, 3);
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.wait(0.3);
    face.wear(GLADLY);
    yield* b.over(1.75, (part, t) => {
        const out = ease(t / 0.22) * (1 - ease((part - 0.88) / 0.12));
        b.hold(side, 18 + 7 * sin(t * 15) * out, -6 + 32 * out, 0.02);
        rig.lean.to(-way * 0.09 * out);
        rig.hop.to(-2.4 * abs(sin(t * 7.5)) * out, 34, 0.7);
    });
    yield* b.wait(0.3);
}

/** Two steps this way, two steps that way, arms in turn, and a jump with stars in his eyes. */
export function* dances(b: PageBimo): Doing {
    const { rig, face } = b;
    const x = rig.x;
    const beat = 0.36;
    face.wear(GLADLY);
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.over(beat * 10, (part, t) => {
        const count = floor(t / beat);
        const at = (t / beat) % 1;
        const way = count % 2 ? 1 : -1;
        const starts = ease(t / 0.3) * (1 - ease((part - 0.94) / 0.06));
        // Down on the beat, up between two.
        rig.tall.to(TALL * (0.88 + 0.2 * sin(at * PI)), 30, 0.55);
        rig.x = x + 7 * sin((t / beat) * (PI / 2)) * starts;
        rig.lean.to(way * 0.17 * starts, 20, 0.55);
        rig.sway.to(way * 3.4 * starts, 22, 0.5);
        for (const side of [0, 1] as const) {
            const up = (side ? 1 : -1) === way;
            b.hold(side, up ? 15 : 22, up ? 25 : 1, 0.035);
        }
    });
    face.wear(STARRY);
    yield* b.crouch(0.6);
    yield* springs(b, clamp(roomOver(b) - 50, 6, 30), () => {
        for (const side of [0, 1] as const) b.hold(side, 20, 22, 0.02);
    });
    rig.splash(6, 330, b.luck());
    yield* b.wait(1);
}

/** He blows a bubble, watches it go up, and can't leave it alone. */
function* bubbles(b: PageBimo): Doing {
    const { rig, face } = b;
    const { x } = rig;
    const way = b.luck() < 0.5 ? -1 : 1;
    const top = () => rig.y + rig.hop.at - 7.5 * rig.lift.at - rig.height;
    // A breath in.
    face.wear(CALMLY);
    rig.tall.to(TALL * 1.16, 12, 0.7);
    rig.size.to(1.07, 12, 0.8);
    yield* b.wait(0.5);
    face.wear(STRAINED);
    const film = (at: { x: number; y: number }, round: number, bend = 0) => {
        rig.prop(0, ring(at.x, at.y, round, 0.8), 1.5);
        // The light on it.
        rig.prop(1, { ...bow(at.x - round * 0.44 + bend, at.y - round * 0.44, round * 0.26, round * 0.08, 0.7), turn: -PI / 4 }, 0.5);
    };
    let at = { x, y: 0 };
    const size = 13;
    yield* b.over(1.3, (part, t) => {
        const round = 2 + (size - 2) * ease(part);
        rig.tall.to(TALL * (1.16 - 0.26 * part), 14, 0.7);
        rig.size.to(1.07 - 0.07 * part, 14, 0.8);
        rig.sway.to(0.8 * sin(t * 50));
        at = { x: x + way * 3 * part, y: top() - round + 1.5 };
        film(at, round);
    });
    face.wear(null);
    rig.tall.speed += 90;
    const from = at;
    yield* b.over(1.7, (part, t) => {
        at = { x: from.x + way * (17 * ease(part) + 2.5 * sin(t * 4)), y: from.y - 15 * ease(part) - 1.5 * sin(t * 3.3) };
        film(at, size, 0.8 * sin(t * 4));
        b.lookTo(at.x, at.y - 20, 0.3);
        rig.legs.to(1);
        rig.lift.to(ease(part * 2));
    });
    // One finger.
    const side = way > 0 ? 1 : 0;
    yield* b.over(0.34, (part) => {
        film(at, size);
        rig.reach(side, rig.x + way * 17 + (at.x - rig.x - way * 17) * ease(part) * 0.7, top() + 14 + (at.y + size - top() - 14) * ease(part), 0.01);
        rig.lift.to(1);
    });
    rig.prop(0, { ...at, r: 0 }, 1);
    rig.splash(6, 190, b.luck(), { ...at, round: size });
    face.do("startle");
    rig.tall.speed -= 130;
    yield* b.wait(1.1);
}

/** A bar with a drop at each end, up over his head. */
function* lifts(b: PageBimo): Doing {
    const { rig, face } = b;
    const { x } = rig;
    const bar = (y: number, tilt = 0, grown = 1) => {
        const [dx, dy] = [28 * grown * cos(tilt), 28 * grown * sin(tilt)];
        rig.prop(0, stroke(x - dx, y - dy, x + dx, y + dy, 1.3), 1);
        for (const way of [-1, 1]) {
            const at = { x: x + way * dx, y: y + way * dy };
            rig.prop(way > 0 ? 1 : 2, { ...at, w: 0.8, h: 6.5 * grown, r: 2.4, turn: tilt }, 1);
            rig.prop(way > 0 ? 3 : 4, { x: at.x - way * 5.6 * cos(tilt), y: at.y - way * 5.6 * sin(tilt), h: 4 * grown, r: 2, turn: tilt }, 1);
        }
    };
    const grips = (y: number) => {
        for (const side of [0, 1] as const) rig.reach(side, x + (side ? 17 : -17), y, 0.015);
    };
    const [low, chest, high] = [rig.y - 9, rig.y - 23, rig.y - 60];
    face.lookAt(0, 0.35, 1);
    yield* b.over(0.45, (part) => bar(low, 0, ease(part)));
    face.wear(FIRMLY);
    yield* b.over(0.4, (part) => {
        bar(low);
        rig.legs.to(1);
        rig.lift.to(0.2);
        rig.tall.to(TALL * 0.8);
        if (part > 0.3) grips(low);
    });
    face.wear(STRAINED);
    yield* b.over(0.55, (part) => {
        const y = low + (chest - low) * ease(part);
        bar(y, 0.05 * sin(part * 9));
        grips(y);
        rig.lift.to(0.7);
        rig.tall.to(TALL * 0.9);
    });
    yield* b.over(0.35, (part) => {
        bar(chest + 3 * arch(part));
        grips(chest + 3 * arch(part));
        rig.lift.to(0.2);
    });
    // Up. It shakes, and so does he.
    yield* b.over(0.7, (part, t) => {
        const y = chest + (high - chest) * ease(part * 1.05);
        const tilt = 0.08 * sin(t * 21) * (1 - part * 0.4);
        bar(y, tilt);
        grips(y);
        rig.lift.to(1);
        rig.tall.to(TALL * (0.8 + 0.2 * part));
        rig.sway.to(1.1 * sin(t * 70), 60, 0.7);
    });
    yield* b.over(1.05, (part, t) => {
        if (part > 0.45) face.wear(GLADLY);
        bar(high, 0.045 * sin(t * 13) * (1 - part));
        grips(high);
        rig.sway.to(0.7 * sin(t * 60) * (1 - part), 60, 0.7);
    });
    // And let go.
    const takes = sqrt((2 * (low - high)) / 1500);
    yield* b.over(takes, (_, t) => bar(high + fell(t)));
    rig.hop.speed -= 130;
    rig.tall.speed += 150;
    rig.splash(4, 150, b.luck());
    yield* b.over(0.36, (part) => bar(low - 5 * arch(part), 0.1 * arch(part)));
    face.wear(GLADLY);
    yield* b.wait(0.8);
}

/** Parcels out of himself, one on the other, until he is too proud of them. */
function* stacks(b: PageBimo): Doing {
    const { rig, face } = b;
    const way = b.luck() < 0.5 ? -1 : 1;
    const side = way > 0 ? 1 : 0;
    const { x, y } = rig;
    const at = x + way * 33;
    const places = [0, 1, 2].map((i) => ({ x: at + [0, 1.6, -1.2][i] * way, y: y - 6.8 - 13.4 * i }));
    const box = (i: number, { x: bx, y: by }: { x: number; y: number }, turn = 0, grown = 1) => {
        rig.prop(i, { x: bx, y: by, w: 5 * grown, h: 5 * grown, r: 1.6, turn }, 0.4);
        rig.mark(i, { x: bx + 3.6 * grown * sin(turn), y: by - 3.6 * grown * cos(turn), h: 2.2 * grown, r: 0.75, turn });
    };
    const stand = (count: number) => {
        for (let i = 0; i < count; i++) box(i, places[i]);
    };
    rig.legs.to(1);
    rig.lift.to(1);
    for (const i of [0, 1, 2]) {
        const hand = { x: x + way * 19, y: y - 23 };
        yield* b.over(0.3, (part) => {
            stand(i);
            box(i, hand, 0, ease(part));
            rig.reach(side, hand.x - way * 4, hand.y + 5, 0.02);
            face.lookAt(0.5 * way, 0.1, 0.4);
        });
        if (i === 2) yield* b.crouch(0.3);
        yield* b.over(i === 2 ? 0.42 : 0.34, (part) => {
            stand(i);
            const to = places[i];
            const put = flight(ease(part), hand.x, hand.y, to.x, to.y, 8 + 5 * i);
            box(i, put, 0.25 * way * arch(part));
            rig.reach(side, put.x - way * 6, put.y + 4, 0.01);
            rig.lift.to(1);
            rig.tall.to(TALL * (1 + 0.1 * i), 24, 0.6);
            b.lookTo(put.x, put.y, 0.3);
        });
        rig.tall.to(TALL);
    }
    // Look at that.
    face.wear(GLADLY);
    yield* b.over(0.75, (_, t) => {
        stand(3);
        rig.hop.to(-3 * abs(sin(t * 9)), 34, 0.7);
    });
    face.wear(null);
    face.lookAt(0.55 * way, -0.1, 1);
    // It leans, this way and that way, and comes down over him.
    const leans = (tilt: number, apart = 0) => {
        places.forEach((place, i) => {
            const up = y - place.y;
            box(i, { x: place.x + up * sin(tilt) * (1 + apart * i * 0.4), y: y - up * cos(tilt) }, tilt * (1 + 0.3 * i));
        });
    };
    yield* b.over(0.8, (part, t) => {
        leans(0.13 * sin(t * 8) * (0.4 + part));
        if (part > 0.5) face.wear(AMAZED);
    });
    yield* b.over(0.42, (part) => {
        leans(-way * 1.5 * part ** 2.2, part);
        if (part > 0.6) rig.tall.to(TALL * 0.62, 34, 0.7);
        for (const hand of [0, 1] as const) b.hold(hand, 17, 20, 0.03);
    });
    rig.tall.speed -= 200;
    rig.splash(6, 200, b.luck());
    face.do("dizzy");
    yield* b.wait(0.35);
    rig.tall.to(TALL, 17, 0.3);
    yield* b.wait(1.15);
}

/** A part of him runs off, and he runs after it. */
function* chases(b: PageBimo): Doing {
    const { rig, face } = b;
    const x0 = rig.x;
    // He shivers, and out it is.
    yield* b.over(0.36, (part, t) => rig.sway.to(2.4 * part * sin(t * 62), 60, 0.6));
    rig.tall.speed -= 120;
    const [near, far] = [x0 + 34, x0 + 104];
    const floorAt = rig.y - 6.6;
    yield* b.over(0.4, (part) => {
        const at = flight(part, x0 + 10, rig.y - 20, near, floorAt, 22);
        small(b, at.x, at.y, part * 2 * PI);
    });
    face.do("startle");
    b.lookTo(near, rig.y - 8, 1);
    yield* b.over(0.55, (part) => small(b, near, floorAt - 3 * abs(sin(part * 2 * PI)), 0, { x: -1, y: -0.6 }));
    // There it goes, five hops, and he after it.
    const runs = (t: number) => {
        const part = min(1, t / 1.05);
        small(b, near + (far - near) * part, floorAt - 9 * abs(sin(part * 5 * PI)), 0.2 * cos(part * 5 * PI), { x: 1.1, y: 0 });
    };
    yield* b.over(0.22, (_, t) => runs(t));
    rig.way = 1;
    yield* b.beside(b.run(far - 32), (t) => runs(t + 0.22));
    // It jumps over him. He looks up, and it comes down right into him.
    yield* b.over(0.8, (part) => {
        const at = flight(part, far, floorAt, rig.x, rig.y - rig.height * 0.8, 40);
        small(b, at.x, at.y, -part * 4);
        b.lookTo(at.x, at.y, 0.3);
        if (part > 0.5) face.wear(AMAZED);
    });
    yield* gulps(b);
}

/** A drop on a string: three times down and up, and twice straight out, back into his hand. */
function* yoyos(b: PageBimo): Doing {
    const { rig, face } = b;
    const side = b.luck() < 0.5 ? 0 : 1;
    const way = side ? 1 : -1;
    rig.legs.to(1);
    rig.lift.to(1);
    let spin = 0;
    const string = (hand: { x: number; y: number }, to: { x: number; y: number }) => {
        rig.reach(side, hand.x, hand.y, 0.01);
        rig.prop(0, stroke(hand.x, hand.y, to.x, to.y, 0.5), 0.6);
        rig.prop(1, { ...to, r: 4.6 }, 0.6);
        spin += 0.42;
        rig.mark(0, { x: to.x + 2 * cos(spin), y: to.y + 2 * sin(spin), r: 0.9 });
    };
    const hand = { x: rig.x + way * 26, y: rig.y - 30 };
    yield* b.over(0.3, (part) => rig.reach(side, rig.x + way * (17 + 9 * part), rig.y - 24 - 6 * part, 0.02));
    for (const deep of [36, 48, 58]) {
        yield* b.over(0.92, (part) => {
            const down = deep * sin(part * PI) ** 0.8;
            const dips = 3 * sin(part * 2 * PI);
            string({ x: hand.x, y: hand.y + dips }, { x: hand.x, y: hand.y + dips + 6 + down });
            b.lookTo(hand.x, hand.y + down, 0.2);
        });
    }
    face.wear(GLADLY);
    for (const throws of [0, 1]) {
        yield* b.over(0.66, (part) => {
            const out = sin(part * PI) ** 0.75;
            const tilt = 0.5 - 0.75 * ease(part * 1.3) - 0.1 * throws;
            const from = { x: hand.x + way * 4 * out, y: hand.y + 5 - 5 * out };
            const long = 6 + 34 * out;
            string(from, { x: from.x + way * long * cos(tilt), y: from.y + long * sin(tilt) });
            rig.lean.to(way * 0.12 * out, 24, 0.6);
        });
    }
    rig.lean.to(0);
    yield* b.wait(0.6);
}

/** Who is coming? A telescope, out in two clicks, to one side and then the other. */
function* spies(b: PageBimo): Doing {
    const { rig, face } = b;
    let way = b.luck() < 0.5 ? -1 : 1;
    rig.legs.to(1);
    rig.lift.to(1);
    for (const turn of [0, 1]) {
        const [out, tilt] = [way, turn];
        yield* b.over(2, (part, t) => {
            const long = 9 * ease(t / 0.16) + 9 * ease((t - 0.34) / 0.16);
            const shut = 1 - ease((part - 0.9) / 0.1);
            const { x, y } = rig.middle;
            const lifts = -0.12 - 0.16 * sin(t * 2.1 + tilt);
            const eye = { x: x + out * 13, y: y - 5 };
            const along = (far: number) => ({ x: eye.x + out * far * cos(lifts), y: eye.y + far * sin(lifts) });
            const [mid, end] = [along(9), along(8 + long * shut)];
            rig.prop(0, stroke(eye.x, eye.y, mid.x, mid.y, 3.2), 0.8);
            rig.prop(1, stroke(mid.x, mid.y, end.x, end.y, 4.2), 0.8);
            rig.mark(0, { x: end.x + out * 2.4, y: end.y, h: 2, r: 0.9, turn: lifts });
            rig.reach(out > 0 ? 1 : 0, mid.x, mid.y + 5, 0.02);
            face.lookAt(0.5 * out, -0.12 + lifts * 0.4, 0.3);
            rig.lean.to(out * 0.08);
            rig.sway.to(out * 2.4);
        });
        way = -way as 1 | -1;
    }
    face.lookAt(0, 0, 1);
    yield* b.wait(0.4);
}

/** Head over heels. */
function* flips(b: PageBimo): Doing {
    const { rig, face } = b;
    const way = b.luck() < 0.5 ? -1 : 1;
    const up = clamp(roomOver(b) - 44, 14, 44);
    yield* b.crouch(0.75, way);
    yield* springs(
        b,
        up,
        (part) => {
            const tucks = part > 0.14 && part < 0.84;
            rig.legs.to(tucks ? 0 : 1, 40, 0.9);
            rig.tall.to(TALL * (tucks ? 0.94 : 1.05), 30, 0.7);
            rig.lean.to(0);
            rig.spin = way * 2 * PI * ease((part - 0.06) / 0.88);
        },
        1150,
    );
    face.wear(GLADLY);
    rig.lift.to(1);
    yield* b.over(0.7, (part) => {
        for (const side of [0, 1] as const) b.hold(side, 21, 20 * (1 - ease((part - 0.7) / 0.3)), 0.03);
    });
}

/** As long as he gets, a yawn, and back into shape. */
export function* stretches(b: PageBimo): Doing {
    const { rig, face } = b;
    const high = min(1.5, (roomOver(b) - 6) / TALL);
    face.wear(CALMLY);
    rig.lift.to(0.5);
    rig.legs.to(1);
    yield* b.over(1.5, (part, t) => {
        const up = ease(t / 0.8);
        rig.tall.to(TALL * (1 + (high - 1) * up), 10, 0.8);
        rig.lean.to(0.12 * sin(part * PI * 1.6));
        for (const side of [0, 1] as const) b.hold(side, 13 + 5 * up + 0.7 * sin(t * 50) * up, 6 + 24 * up, 0.05);
    });
    rig.tall.to(TALL * 0.86, 22, 0.4);
    rig.lean.to(0);
    face.wear(null);
    yield* b.wait(0.7);
}

/** He lies down over the edge and reads what is under him, line by line. */
function* reads(b: PageBimo): Doing {
    const { rig, face } = b;
    const [from, to] = [rig.x, rig.x - 30];
    rig.way = -1;
    rig.legs.to(0, 18, 0.9);
    rig.lift.to(0, 18, 0.8);
    yield* b.over(3.6, (part, t) => {
        rig.tall.to(TALL * 0.66, 12, 0.7);
        const line = (t / 1.2) % 1;
        // Arabic: from right to left, and back for the next line.
        const at = line < 0.86 ? 0.5 - 1 * (line / 0.86) : -0.5 + ease((line - 0.86) / 0.14);
        face.lookAt(at, 0.42, 0.2);
        rig.sway.to(3 * at, 14, 0.7);
        rig.x = from + (to - from) * ease(part) + 1.4 * sin(t * 4);
    });
    // I see.
    rig.tall.to(TALL);
    face.go("nod");
    yield* b.wait(1.1);
}

/** Ah... ah... and he is somewhere else. */
function* sneezes(b: PageBimo): Doing {
    const { rig, face } = b;
    const way = b.luck() < 0.5 ? -1 : 1;
    face.lookAt(0.1 * way, -0.2, 1.6);
    // Twice a breath in, and it nearly comes the first time.
    yield* b.over(1.48, (_, t) => {
        const tickles = t < 0.75 ? ease(t / 0.4) * 0.5 - 0.35 * ease((t - 0.5) / 0.25) : 0.15 + 0.85 * ease((t - 0.75) / 0.45);
        rig.tall.to(TALL * (1 + 0.24 * tickles), 14, 0.6);
        rig.lean.to(-way * 0.18 * tickles);
        rig.sway.to(0.7 * tickles * sin(t * 70), 60, 0.7);
        face.wear(tickles > 0.3 ? TICKLED : null);
    });
    face.wear(STRAINED);
    rig.tall.speed -= 380;
    rig.lean.to(way * 0.24, 30, 0.6);
    const { x, y } = rig.middle;
    rig.splash(6, 270, b.luck(), { x: x + way * 17, y: y - 2, round: 5 });
    const from = rig.x;
    rig.tall.to(TALL);
    yield* b.over(0.34, (part) => {
        rig.x = from - way * 13 * ease(part * 1.2);
        rig.hop.to(-5 * arch(part), 40, 0.8);
    });
    rig.lean.to(0);
    yield* b.wait(0.2);
    // Did anybody see that?
    face.wear(null);
    face.lookAt(0.55, 0, 0.5);
    yield* b.wait(0.5);
    face.lookAt(-0.55, 0, 0.5);
    yield* b.wait(0.6);
}

/** Flatter and flatter, until he sleeps. Only something from outside ends it. */
export function* sleeps(b: PageBimo): Doing {
    const { rig, face } = b;
    rig.legs.to(0, 14, 0.9);
    rig.lift.to(0, 14, 0.8);
    for (let t = 0; ; t += 1 / 60) {
        // His lids get heavy, he nods off, his head comes up again, and then he is gone.
        const heavy = t < 3.4 ? ease(t / 3.2) : t < 4 ? 0.2 : 0.2 + 0.8 * ease((t - 4) / 1.6);
        face.wear(heavy > 0.97 ? CALMLY : drowsy(heavy));
        rig.sway.to(t < 3.4 ? 5 * ease((t - 2.2) / 1.2) : 0, t < 3.4 ? 6 : 18, 0.6);
        if (t < 6) face.lookAt(0, 0.3 * heavy, 0.3);
        const deep = ease((t - 4.4) / 2.4);
        const breath = sin((t - 6.3) * 1.5) * deep;
        rig.tall.to(TALL * (1 - 0.24 * deep) + 1.5 * breath, 9, 0.8);
        // One z after the other out of him, bigger and bigger, up and away.
        for (const i of [0, 1]) {
            const at = (t - 7.4) / 4.2 - i * 0.5;
            const part = at - floor(at);
            if (at < 0) continue;
            const size = (0.55 + 0.75 * part) * ease(part / 0.16) * (1 - ease((part - 0.78) / 0.22));
            const [x, y] = [rig.x + 13 + 13 * part + 2.5 * sin(part * 6), rig.y - 25 - 18 * part];
            const [wide, tall, r] = [2.7 * size, 2.9 * size, 0.75 * size];
            rig.prop(3 * i, { x, y: y - tall, w: wide, r }, 0.3);
            rig.prop(3 * i + 1, stroke(x + wide, y - tall, x - wide, y + tall, r), 0.3);
            rig.prop(3 * i + 2, { x, y: y + tall, w: wide, r }, 0.3);
        }
        yield;
    }
}

/** How much is free over his feet right now. */
export const roomOver = (b: PageBimo) => (b.ledge ? headroom(b.world, b.ledge, b.rig.x - 20, b.rig.x + 20) : 160);

export type Play = {
    play: (b: PageBimo) => Doing;
    needs: Room;
    /** Small enough for when the merchant works. */
    quiet?: true;
};

/** Everything he can do by himself. */
export const PLAYS = {
    dangles: { play: dangles, needs: [38, 38, 50, 12], quiet: true },
    fishes: { play: fishes, needs: [26, 46, 76, 44] },
    juggles: { play: juggles, needs: [28, 28, 72, 0] },
    skips: { play: skips, needs: [30, 30, 66, 0] },
    keepsUp: { play: keepsUp, needs: [46, 46, 88, 0] },
    bounces: { play: bounces, needs: [34, 34, 64, 0] },
    teeters: { play: teeters, needs: "end" },
    hides: { play: hides, needs: [24, 24, 50, 0], quiet: true },
    waves: { play: waves, needs: [32, 32, 62, 0], quiet: true },
    dances: { play: dances, needs: [36, 36, 66, 0] },
    bubbles: { play: bubbles, needs: [42, 42, 92, 0] },
    lifts: { play: lifts, needs: [36, 36, 72, 0] },
    stacks: { play: stacks, needs: [48, 48, 68, 0] },
    chases: { play: chases, needs: [26, 116, 82, 0] },
    yoyos: { play: yoyos, needs: [74, 74, 50, 42] },
    spies: { play: spies, needs: [46, 46, 52, 0], quiet: true },
    flips: { play: flips, needs: [26, 26, 72, 0] },
    stretches: { play: stretches, needs: [28, 28, 66, 0], quiet: true },
    reads: { play: reads, needs: [58, 28, 34, 0], quiet: true },
    sneezes: { play: sneezes, needs: [42, 42, 56, 0], quiet: true },
} as const satisfies Record<string, Play>;
export type PlayName = keyof typeof PLAYS;
