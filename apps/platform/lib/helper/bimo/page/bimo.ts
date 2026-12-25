/**
 * Bimo out on a page. He stands on real edges (world.ts) with a real body
 * (rig.ts), and does one thing at a time. A thing he does is a generator: it
 * runs until its next `yield`, once a tick, so "walk there, look down, jump"
 * reads like that (ways.ts, plays.ts, orders.ts). What he does next is life.ts.
 */
import { Face } from "../face";
import { TICK } from "../liquid";
import { clamp, ease } from "../stage";
import { LEG, Rig, TALL, type PageDrawing } from "./rig";
import { EMPTY, headroom, ledgeUnder, type Ledge, type Place, type World } from "./world";

const { abs, sign, min, max, sqrt, sin, PI, atan2 } = Math;

/** Something he does, tick by tick. */
export type Doing = Generator<undefined, void, undefined>;

/** Pixels a second a second. A drop as big as a thumbnail falls like this. */
export const GRAVITY = 2000;
export const WALKS = 58;
export const RUNS = 190;
/** Falling faster than this he waves his arms. */
const SCARY = 560;

export class PageBimo {
    clock = 0;
    readonly face: Face;
    readonly rig: Rig;
    world: World = EMPTY;
    /** What he stands on. Null in the air. */
    ledge: Ledge | null = null;
    /** Between two edges, by a way of his own: only a hand interrupts that. */
    onTheWay = false;
    /** Whether he shows at all. */
    out = false;
    /** The pointer that holds him. */
    hand: { x: number; y: number } | null = null;

    private doing: Doing | null = null;
    private next: (() => Doing) | null = null;
    private aim: { x: number; speed: number; back: boolean } | null = null;
    private pace = 0;
    private readonly random: () => number;

    constructor(rightToLeft = true, seed = Math.floor(Math.random() * 2 ** 32), random: () => number = Math.random) {
        this.face = new Face(rightToLeft, seed, true);
        this.rig = new Rig(this.face);
        this.random = random;
    }

    /* ---- From outside ---- */

    /** The page as it is now. The edge he stands on may have moved, and he with it, or be gone. */
    see(world: World): void {
        this.world = world;
        if (!this.ledge) return;
        const same = world.ledges.find(({ id }) => id === this.ledge?.id) ?? null;
        this.ledge = same;
        if (!same && !this.onTheWay && this.out) this.start(() => this.dropped());
    }

    /** Puts him on an edge, without a way to it. */
    stand({ ledge, x }: Place): void {
        this.ledge = ledge;
        this.out = true;
        this.onTheWay = false;
        this.pace = 0;
        this.aim = null;
        Object.assign(this.rig, { grounded: true, spin: 0, dangle: null, from: -Infinity, to: Infinity });
        this.rig.put(x, ledge.top);
    }

    /** Whole, at a point of the page where nothing holds him. A way of his own has to begin at once. */
    appear(x: number, y: number): void {
        const { rig } = this;
        this.rest();
        this.leaveGround();
        this.out = true;
        for (const [spring, at] of [[rig.tall, TALL], [rig.legs, 0], [rig.lift, 0], [rig.sway, 0], [rig.lean, 0], [rig.hop, 0], [rig.hidden, 0], [rig.size, 1]] as const) spring.set(at);
        Object.assign(rig, { spin: 0, dangle: null, from: -Infinity, to: Infinity });
        rig.put(x, y);
    }

    /** Ends what he does and starts this, as soon as he has something under his feet. */
    start(doing: () => Doing): void {
        this.next = doing;
    }
    /** A hand does not wait for that. */
    seize(doing: () => Doing): void {
        this.next = doing;
        this.onTheWay = false;
    }
    /** Whether he does something now, or is about to. */
    get busy(): boolean {
        return this.doing !== null || this.next !== null;
    }
    /** Whether a picture of him would change by itself. */
    get moves(): boolean {
        return this.out && (this.busy || this.rig.stirs || this.hand !== null);
    }
    /** 0 to 1. */
    luck(): number {
        return this.random();
    }

    /** Whole ticks only: a doing counts them. */
    step(seconds: number): void {
        for (let i = Math.round(seconds / TICK); i > 0; i--) this.tick();
    }
    write(into: PageDrawing): void {
        if (this.out) this.rig.write(into);
        else into.shapes.fill(0);
    }

    private tick(): void {
        this.clock += TICK;
        const { rig } = this;
        if (this.next && !this.onTheWay) {
            this.doing?.return();
            this.rest();
            this.doing = this.next();
            this.next = null;
        }
        if (this.doing?.next().done) {
            this.doing = null;
            this.rest();
        }

        const [x, y, before] = [rig.x, rig.y, this.pace];
        this.goOn();
        if (this.ledge && !this.onTheWay) {
            // Carried by what he stands on. He feels it.
            const carried = this.ledge.top - y;
            if (abs(carried) > 0.2) rig.tall.speed += clamp(carried * 6, -80, 80);
            rig.y = this.ledge.top;
            // Under something low he gets flat before he is there.
            const ahead = rig.way * (abs(this.pace) > 4 ? clamp(abs(this.pace) * 0.25, 18, 44) : 0);
            rig.roof = headroom(this.world, this.ledge, rig.x - 16 + min(0, ahead), rig.x + 16 + max(0, ahead), 90);
        } else rig.roof = Infinity;
        // He starts and his head stays behind; he stops and it goes on.
        rig.sway.speed -= (this.pace - before) * 0.85;
        rig.flow(TICK, rig.grounded ? rig.x - x : 0);
        this.face.step(TICK);
    }

    /** Back to how he stands when he does nothing in particular. */
    private rest(): void {
        const { rig } = this;
        this.aim = null;
        rig.dangle = null;
        if (this.ledge) Object.assign(rig, { spin: 0, from: -Infinity, to: Infinity });
        rig.tall.to(TALL);
        rig.sway.to(0);
        rig.lean.to(0);
        rig.hop.to(0);
        rig.size.to(1);
        rig.hidden.to(0);
        this.face.wear(null);
    }

    /** Along the edge, towards where he is going: he gets faster, and brakes in time. */
    private goOn(): void {
        const { rig, aim } = this;
        const force = aim && aim.speed > 100 ? 760 : 420;
        const far = aim ? aim.x - rig.x : 0;
        const wants = aim ? sign(far) * min(aim.speed, sqrt(2 * force * 0.8 * abs(far))) : 0;
        this.pace += clamp(wants - this.pace, -force * TICK * 1.3, force * TICK * 1.3);
        if (!rig.grounded) return;
        if (aim && abs(this.pace * TICK) >= abs(far)) {
            rig.x = aim.x;
            this.pace *= 0.6;
            return;
        }
        // Without room for his legs he crawls like a slug: his front goes, then the rest comes after it.
        const crawls = rig.lift.at < 0.3 && aim ? 1 + 0.75 * sin(this.clock * 9) : 1;
        rig.x += this.pace * crawls * TICK;
        if (rig.lift.at < 0.3 && aim) rig.sway.goal = rig.way * (3 + 3 * sin(this.clock * 9 + 0.9));
    }

    /* ---- Words his doings are made of ---- */

    *wait(seconds: number): Doing {
        for (let t = 0; t < seconds; t += TICK) yield;
    }
    /** Calls `each` every tick for so long, with how far it is from 0 to 1 and the seconds so far. Ends with a full 1. */
    *over(seconds: number, each: (part: number, t: number) => void): Doing {
        for (let t = TICK; t < seconds; t += TICK) {
            each(t / seconds, t);
            yield;
        }
        each(1, seconds);
        yield;
    }

    /** One doing, and `each` beside it every tick. */
    *beside(doing: Doing, each: (t: number) => void): Doing {
        for (let t = TICK; !doing.next().done; t += TICK) {
            each(t);
            yield;
        }
    }

    /** Legs out and up on them, where there is room. Else he stays flat. */
    get upright(): boolean {
        return this.rig.roof > TALL * 0.7 + LEG;
    }

    /** To a point of the edge he is on. `back`: he looks at where he comes from. */
    *walk(to: number, { speed = WALKS, back = false }: { speed?: number; back?: boolean } = {}): Doing {
        const { rig, face } = this;
        if (abs(to - rig.x) < 1.5) {
            rig.x = to;
            return;
        }
        const way = to > rig.x ? 1 : -1;
        rig.way = way;
        face.lookAt((back ? -1 : 1) * way * 0.62, 0.04, 0.7);
        rig.legs.to(this.upright ? 1 : 0);
        rig.lift.to(this.upright ? 1 : 0);
        yield* this.wait(speed > 100 ? 0.12 : 0.16);
        const runs = speed > 100;
        while (abs(to - rig.x) > 0.5) {
            this.aim = { x: to, speed: this.upright ? speed : min(speed, 74), back };
            const legs = this.upright ? 1 : 0;
            rig.legs.to(legs);
            rig.lift.to(legs);
            rig.tall.to(runs ? TALL * 0.97 : TALL * 0.94);
            const brakes = abs(to - rig.x) < 34 && runs;
            rig.lean.to(brakes ? -way * 0.16 : way * (runs ? 0.2 : 0.05));
            // He looks where he goes, and now and then around.
            if (abs(to - rig.x) > 16) face.lookAt((back ? -1 : 1) * way * 0.62, 0.04 + 0.06 * sin(this.clock * 1.7), 0.25);
            yield;
        }
        this.aim = null;
        rig.lean.to(0);
        if (runs) yield* this.wait(0.18);
    }
    run(to: number): Doing {
        return this.walk(to, { speed: RUNS });
    }

    /** Sits down into a drop again. */
    *settle(seconds = 0.3): Doing {
        const { rig } = this;
        rig.legs.to(0, 16, 0.8);
        rig.lift.to(0, 17, 0.42);
        yield* this.wait(seconds);
    }

    /** Down like a spring before a jump: the deeper, the longer. */
    *crouch(deep: number, way = 0): Doing {
        const { rig } = this;
        rig.legs.to(1);
        rig.lift.to(0.15, 26, 0.7);
        rig.tall.to(TALL * (1 - 0.5 * deep), 24, 0.6);
        rig.lean.to(way * 0.16 * deep);
        yield* this.wait(0.09 + 0.13 * deep);
    }

    /** Through the air to a point of an edge, `over` so many pixels above the higher end of the way. */
    *leap(to: Place, over: number, gravity = GRAVITY): Doing {
        const { rig } = this;
        const [x0, y0] = [rig.x, rig.y];
        const up = max(y0 - to.ledge.top, 0) + over;
        const lift = sqrt(2 * gravity * up);
        const takes = lift / gravity + sqrt((2 * max(0, up + to.ledge.top - y0)) / gravity);
        rig.vx = (to.x - x0) / takes;
        this.leaveGround();
        rig.tall.speed += min(420, lift * 0.6);
        if (abs(to.x - x0) > 12) this.face.lookAt(sign(to.x - x0) * 0.5, -0.1, takes);
        for (let t = TICK; t < takes; t += TICK) {
            rig.x = x0 + rig.vx * t;
            rig.y = y0 - lift * t + (gravity * t * t) / 2;
            rig.vy = gravity * t - lift;
            this.fly();
            yield;
        }
        const now = this.world.ledges.find(({ id }) => id === to.ledge.id);
        if (!now || abs(now.top - to.ledge.top) > 30) return yield* this.fall();
        this.land({ ledge: now, x: to.x });
        yield;
    }

    /** Down until something holds him. */
    *fall(): Doing {
        const { rig, world } = this;
        this.leaveGround();
        for (;;) {
            const y = rig.y;
            rig.vy = min(1300, rig.vy + GRAVITY * TICK);
            rig.x += rig.vx * TICK;
            rig.y += rig.vy * TICK;
            // The sides of the page throw him back.
            const { left, right, bottom } = this.world.view;
            if (rig.x < left + 20 || rig.x > right - 20) {
                rig.x = clamp(rig.x, left + 20, right - 20);
                rig.vx *= -0.55;
                rig.sway.speed += rig.vx * 0.5;
            }
            this.fly();
            const under = rig.vy > 0 ? ledgeUnder(this.world, rig.x, y - 14) : null;
            if (under && under.top <= rig.y + 1) {
                this.land({ ledge: under, x: rig.x });
                yield;
                return;
            }
            if (rig.y > bottom + 80 && world.ledges.length > 0) {
                // Out of sight. life.ts brings him back.
                this.vanish();
                return;
            }
            yield;
        }
    }

    leaveGround(): void {
        this.ledge = null;
        this.aim = null;
        this.pace = 0;
        this.onTheWay = true;
        this.rig.grounded = false;
    }
    land({ ledge, x }: Place): void {
        const { rig } = this;
        const speed = rig.vy;
        this.ledge = ledge;
        this.onTheWay = false;
        Object.assign(rig, { x, y: ledge.top, grounded: true, spin: 0 });
        rig.lands(speed);
        rig.lift.to(0.1, 26, 0.5);
        rig.tall.to(TALL);
        rig.lean.to(0);
        if (speed > 330) rig.splash(speed > 620 ? 6 : 4, min(420, speed * 0.55), this.luck());
        this.pace = clamp(rig.vx * 0.3, -40, 40);
        rig.vx = rig.vy = 0;
    }
    /** Gone at once, whatever he was doing. */
    quit(): void {
        this.doing?.return();
        this.doing = this.next = null;
        this.rest();
        this.vanish();
    }
    vanish(): void {
        this.out = false;
        this.onTheWay = false;
        this.ledge = null;
        this.hand = null;
        this.rig.vx = this.rig.vy = 0;
    }

    /** How he looks in the air: drawn out along his way, head first up and feet first down. */
    fly(): void {
        const { rig } = this;
        const { vx, vy } = rig;
        rig.lift.to(0.8);
        rig.legs.to(1);
        rig.tall.to(TALL * (1 + min(0.34, abs(vy) / 2300)), 22, 0.5);
        rig.lean.to(clamp(atan2(vx * -vy, vy * vy + 150 * 150) * (vy > 0 ? 0.45 : 1), -0.5, 0.5), 20, 0.7);
        if (vy > SCARY) {
            const { x, y } = rig.middle;
            for (const side of [0, 1] as const) rig.reach(side, x + (side ? 1 : -1) * (17 + 2 * sin(this.clock * 40 + side)), y - 25 + 5 * sin(this.clock * 38 + side * 2), 0.03);
        }
    }

    /** What he stood on is gone: a moment of nothing, a look down, and he falls. */
    private *dropped(): Doing {
        const { rig, face } = this;
        rig.vx = rig.vy = 0;
        this.leaveGround();
        face.lookAt(0, 0.36, 0.6);
        rig.legs.to(1);
        // His legs run on.
        rig.dangle = (side) => ({ x: side * 5 + 5 * sin(this.clock * 34 + side), y: -2 - 2 * sin(this.clock * 34 + side + PI / 2) });
        yield* this.over(0.16, () => {
            rig.tall.to(TALL * 1.12);
        });
        rig.dangle = null;
        yield* this.fall();
        face.lookAt(0, 0, 0.7);
        yield* this.wait(0.4);
    }

    /** A hand of his, so far out to its side and up from the middle of his body. */
    hold(side: 0 | 1, out: number, up: number, seconds = 0.045): void {
        const { x, y } = this.rig.middle;
        this.rig.reach(side, x + (side ? out : -out), y - up, seconds);
    }
    /** The edge he left a moment ago, as it is now. */
    still(ledge: Ledge): Ledge | null {
        return this.world.ledges.find(({ id }) => id === ledge.id) ?? null;
    }

    /** Eyes to a point of the page. */
    lookTo(x: number, y: number, seconds = 0.6): void {
        const from = this.rig.middle;
        const [dx, dy] = [x - from.x, y - from.y];
        this.face.lookAt(0.6 * clamp(dx / 90, -1, 1), 0.42 * clamp(dy / 90, -1, 1), seconds);
    }
}
