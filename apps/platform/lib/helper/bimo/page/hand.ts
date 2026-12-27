/** What Bimo does under someone's hand, and when somebody comes back to him. Each is a Doing (bimo.ts). */
import { clamp, ease } from "../stage";
import { TICK } from "../liquid";
import type { Doing, PageBimo } from "./bimo";
import { AMAZED, CALMLY, GLADLY } from "./looks";
import { stroke, TALL } from "./rig";

const { sin, cos, PI, abs, atan2, hypot, max } = Math;

/** Let go faster than this he is thrown, and not put down. */
const THROWN = 420;

/** Someone has him between two fingers: he hangs from them like slime, his legs run in the air, and where he is let go he flies. */
export function* hangs(b: PageBimo): Doing {
    const { rig, face } = b;
    b.leaveGround();
    Object.assign(rig, { spin: 0, from: -Infinity, to: Infinity });
    rig.hop.to(0);
    rig.size.to(1);
    rig.hidden.to(0);
    let [vx, vy, shaken] = [rig.vx, rig.vy, 0];
    for (let t = 0; b.hand; t += TICK) {
        const { hand } = b;
        // His weight on a rubber band.
        const goal = { x: hand.x, y: hand.y + 12 + rig.height };
        const before = vx;
        vx += ((goal.x - rig.x) * 260 - vx * 11) * TICK;
        vy += ((goal.y - rig.y) * 260 - vy * 13) * TICK;
        rig.x += vx * TICK;
        rig.y += vy * TICK;
        if (before * vx < 0 && abs(before - vx) > 30) shaken++;
        const top = { x: rig.x + rig.lean.at * rig.height, y: rig.y - rig.height + 4 };
        const far = hypot(hand.x - top.x, hand.y - top.y);
        rig.lift.to(0.7);
        rig.legs.to(1);
        rig.tall.to(TALL * (1.12 + clamp(far / 170, 0, 0.55)), 24, 0.5);
        rig.lean.to(clamp(atan2(hand.x - rig.x, max(30, rig.y - hand.y)), -0.7, 0.7), 18, 0.5);
        // What the fingers hold, and the string down to him.
        rig.prop(0, { x: hand.x, y: hand.y, w: 3, r: 4.4 }, 7);
        rig.prop(1, stroke(hand.x, hand.y, top.x, top.y, clamp(7 - far * 0.05, 2.4, 7)), 9);
        const runs = clamp(1.2 - t * 0.5, 0.25, 1);
        rig.dangle = (side) => ({ x: side * 5 - clamp(vx * 0.02, -8, 8) + 6 * runs * sin(t * 24 + (side > 0 ? 0 : PI)), y: 1 - 3 * runs * cos(t * 24 + (side > 0 ? 0 : PI)) });
        face.wear(t < 0.9 ? AMAZED : GLADLY);
        yield;
    }
    rig.dangle = null;
    rig.vx = clamp(vx * 1.15, -900, 900);
    rig.vy = clamp(vy * 1.15, -900, 700);
    rig.tall.speed += 120;
    face.wear(AMAZED);
    const from = rig.y;
    const isThrown = hypot(rig.vx, rig.vy) > THROWN;
    if (isThrown) b.say("flies");
    yield* b.fall();
    face.wear(null);
    if (!b.ledge) return;
    if (isThrown) b.say("lands");
    if (shaken > 5 || rig.y - from > 320) {
        face.do("dizzy");
        yield* b.over(1.5, (part, t) => {
            rig.sway.to(5 * sin(t * 9) * (1 - part), 20, 0.5);
            rig.lift.to(0.6);
        });
        return;
    }
    // Again, again!
    face.wear(GLADLY);
    rig.lift.to(1);
    yield* b.over(0.9, (part, t) => {
        rig.hop.to(-5 * abs(sin(t * 10)) * (1 - part), 40, 0.7);
        for (const side of [0, 1] as const) b.hold(side, 18, 18 * (1 - ease((part - 0.6) / 0.4)), 0.03);
    });
}

/** A hand goes over him, to and fro: he gets flat and warm. */
export function* purrs(b: PageBimo): Doing {
    const { rig, face } = b;
    b.say("laughs");
    rig.legs.to(0);
    rig.lift.to(0);
    yield* b.over(1.8, (part, t) => {
        const goes = 1 - ease((part - 0.75) / 0.25);
        face.wear(CALMLY);
        rig.tall.to(TALL * (1 - 0.2 * goes), 12, 0.6);
        rig.sway.to(1 * sin(t * 62) * goes, 70, 0.7);
        rig.lean.to(0.06 * sin(t * 5) * goes, 14, 0.6);
    });
}

/** Asleep, and somebody is there: he jumps, looks who it is, and is awake. */
export function* wakes(b: PageBimo): Doing {
    const { rig, face } = b;
    face.do("startle");
    rig.tall.speed += 220;
    rig.hop.speed -= 170;
    rig.tall.to(TALL, 19, 0.3);
    yield* b.wait(0.55);
    face.lookAt(0, 0, 0.9);
    rig.legs.to(1);
    rig.lift.to(1);
    yield* b.wait(0.6);
}

/** Let go over his button: he is sucked into it. */
export function* enters(b: PageBimo, home: { x: number; y: number }): Doing {
    const { rig, face } = b;
    b.leaveGround();
    face.wear(GLADLY);
    const from = { x: rig.x, y: rig.y };
    yield* b.over(0.26, (part) => {
        const near = ease(part);
        rig.x = from.x + (home.x - from.x) * near;
        rig.y = from.y + (home.y - from.y) * near;
        rig.size.to(1 - 0.8 * near, 40, 0.9);
        rig.legs.to(0, 40, 0.9);
        rig.lift.to(0, 40, 0.9);
        rig.hidden.to(near > 0.5 ? 1 : 0);
    });
    b.vanish();
}
