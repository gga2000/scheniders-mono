/**
 * Bimo's body on a page: one drop that stands, stretches, bends and melts, two
 * short legs that grow out of it when he goes somewhere, arms when he needs
 * them, and drops that fly off and crawl back. The face (../face.ts) is the same
 * one as in his panel; here it is drawn on the drop.
 *
 * The body is on springs, so whatever moves him, he wobbles after it. Feet that
 * stand never slide. Pixels, y grows downwards. Pure numbers.
 */
import type { Face } from "../face";
import { emptyDrawing, PIECES as FACE_PIECES, type Piece } from "../liquid";
import { arch, clamp, ease } from "../stage";

const { sin, cos, PI, abs, sign, min, max, hypot, atan2, sqrt, exp } = Math;

/** The drop at rest. */
export const TALL = 35;
const WIDE = 37;
/** How far his legs lift him. */
export const LEG = 7.5;
/** A face at size 1 has eyes 150 tall; on the drop they are 14.5. At this size they need more weight. */
const FACE = 0.097;
const BOLDER = 1;

const [TRUNK, HEAD, FOOTING, LEGS, FEET, ARMS] = [0, 1, 2, 3, 5, 7];
const PROPS = 9;
const PROP_COUNT = 8;
const DROPS = PROPS + PROP_COUNT;
const DROP_COUNT = 6;
/** Pieces in the colour of his body, and after them the ones in the colour of his eyes: the face and marks on what he holds. */
export const BODY_PIECES = DROPS + DROP_COUNT;
export const MARK_COUNT = 3;
export const EYE_PIECES = FACE_PIECES + MARK_COUNT;

/** What the painter needs: like Drawing in ../liquid.ts, body first and eyes after it. A body piece's last number is how far it melts. */
export type PageDrawing = {
    boxes: Float32Array;
    shapes: Float32Array;
    forms: Float32Array;
    /** How far the pieces of the face melt into each other. */
    melt: number;
    /** Nothing of him shows above the first or under the second: he is behind something there. */
    from: number;
    to: number;
};
const COUNT = (BODY_PIECES + EYE_PIECES) * 4;
export const emptyPageDrawing = (): PageDrawing => ({
    boxes: new Float32Array(COUNT),
    shapes: new Float32Array(COUNT),
    forms: new Float32Array(COUNT),
    melt: 0,
    from: -Infinity,
    to: Infinity,
});

/** A number on a spring. `pull` is how quickly it goes to its goal, `calm` how little it swings there. */
export class Spring {
    speed = 0;
    goal: number;
    constructor(
        public at: number,
        private readonly usual: { pull: number; calm: number },
        private pull = usual.pull,
        private calm = usual.calm,
    ) {
        this.goal = at;
    }
    to(goal: number, pull = this.usual.pull, calm = this.usual.calm): void {
        this.goal = goal;
        this.pull = pull;
        this.calm = calm;
    }
    /** There at once. */
    set(at: number): void {
        this.at = this.goal = at;
        this.speed = 0;
    }
    flow(h: number): void {
        this.speed += (this.pull * this.pull * (this.goal - this.at) - 2 * this.calm * this.pull * this.speed) * h;
        this.at += this.speed * h;
    }
    get rests(): boolean {
        return abs(this.goal - this.at) < 0.02 * max(1, abs(this.goal)) && abs(this.speed) < 0.3;
    }
}

type Foot = { x: number; y: number; from: number; swing: number; turn: number };
type Hand = { x: number; y: number; out: number; used: boolean };
type Prop = { piece: Piece; reach: number; grown: number; used: boolean };
type Drop = { x: number; y: number; vx: number; vy: number; r: number; lies: number; floor: number };

export class Rig {
    /** Where he stands: between his feet. In the air the same point, wherever it is. */
    x = 0;
    y = 0;
    vx = 0;
    vy = 0;
    /** Which way he goes: 1 right, -1 left. */
    way: 1 | -1 = 1;
    /** Whether something is under him. */
    grounded = true;

    readonly tall = new Spring(TALL, { pull: 19, calm: 0.32 });
    /** 1: his legs are out. */
    readonly legs = new Spring(0, { pull: 22, calm: 0.7 });
    /** How much they carry him: 0 he sits, 1 he stands on them. */
    readonly lift = new Spring(0, { pull: 20, calm: 0.5 });
    /** How far his head is ahead of his feet, in pixels. */
    readonly sway = new Spring(0, { pull: 15, calm: 0.34 });
    readonly lean = new Spring(0, { pull: 14, calm: 0.5 });
    /** Up and down on the spot, without leaving the ground. */
    readonly hop = new Spring(0, { pull: 22, calm: 0.6 });
    /** 1: his face is gone into the drop. */
    readonly hidden = new Spring(0, { pull: 26, calm: 0.9 });
    /** All of him, bigger or smaller. */
    readonly size = new Spring(1, { pull: 16, calm: 0.5 });
    private readonly springs = [this.tall, this.legs, this.lift, this.sway, this.lean, this.hop, this.hidden, this.size];
    /** How far he has rolled, in radians. */
    spin = 0;
    /** The free height over him: he never gets taller. */
    roof = Infinity;
    from = -Infinity;
    to = Infinity;

    /** 0 to 1 through two steps, and how much the feet run instead of walk. */
    private phase = 0.6;
    private runs = 0;
    private goes = 0;
    private readonly feet: [Foot, Foot] = [
        { x: 0, y: 0, from: 0, swing: -1, turn: 0 },
        { x: 0, y: 0, from: 0, swing: -1, turn: 0 },
    ];
    /** Where his feet are when they do not carry him, from the point where he sits or flies. */
    dangle: ((side: -1 | 1) => { x: number; y: number }) | null = null;
    private readonly hands: [Hand, Hand] = [
        { x: 0, y: 0, out: 0, used: false },
        { x: 0, y: 0, out: 0, used: false },
    ];
    private readonly props: Prop[] = Array.from({ length: PROP_COUNT }, () => ({ piece: {}, reach: 5, grown: 0, used: false }));
    private readonly marks: Prop[] = Array.from({ length: MARK_COUNT }, () => ({ piece: {}, reach: 2, grown: 0, used: false }));
    private readonly drops: Drop[] = Array.from({ length: DROP_COUNT }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, lies: -1, floor: 0 }));
    private readonly faceIs = emptyDrawing();

    constructor(readonly face: Face) {}

    /* ---- What his moves use ---- */

    /** Simply there, whole and calm. */
    put(x: number, y: number): void {
        this.x = x;
        this.y = y;
        this.vx = this.vy = 0;
        for (const side of [0, 1]) Object.assign(this.feet[side], { x: x + this.hip(side), y, swing: -1 });
    }
    /** An arm reaches for this point of the page: 0 the left one, 1 the right one. Say it every tick, or it goes back in. */
    reach(side: 0 | 1, x: number, y: number, seconds = 0.05): void {
        const hand = this.hands[side];
        if (hand.out < 0.02) Object.assign(hand, this.shoulder(side));
        const near = seconds > 0 ? 1 - exp(-1 / 60 / seconds) : 1;
        hand.x += (x - hand.x) * near;
        hand.y += (y - hand.y) * near;
        hand.used = true;
    }
    /** Something he makes of himself, at a point of the page. Say it every tick, or he takes it back. */
    prop(i: number, piece: Piece, reach = 4): void {
        Object.assign(this.props[i], { piece, reach, used: true });
    }
    /** A mark in the colour of his eyes on something he made. */
    mark(i: number, piece: Piece): void {
        Object.assign(this.marks[i], { piece, used: true });
    }
    /** Drops fly off him, or from a point of the page or something `round` there, up and to both sides. They fall down and crawl back. */
    splash(count: number, strength: number, luck = 0.5, from?: { x: number; y: number; round?: number }): void {
        const { x, y, round = 4 } = from ?? { x: this.x, y: this.y - 4, round: 14 };
        for (let i = 0; i < min(count, DROP_COUNT); i++) {
            const out = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
            const vary = 0.8 + 0.4 * ((luck * (i + 3) * 7.3) % 1);
            const up = from ? round * sqrt(1 - out * out) : 0;
            Object.assign(this.drops[i], { x: x + out * round, y: y - up, vx: out * strength * 0.42 * vary, vy: -strength * (0.62 - 0.26 * abs(out)) * vary, r: 2.1 + 1.1 * vary, lies: -1, floor: this.y });
        }
    }
    /** He hits the ground at this speed. */
    lands(speed: number): void {
        this.tall.speed -= min(speed * 0.95, 620);
        this.sway.speed += clamp(this.vx * 0.25, -60, 60);
        for (const side of [0, 1]) Object.assign(this.feet[side], { x: this.x + this.hip(side) * 1.25, y: this.y, swing: -1 });
    }
    /** The middle of his body on the page. */
    get middle(): { x: number; y: number } {
        return this.point(LEG * this.lift.at + this.height / 2, 0);
    }
    get height(): number {
        return clamp(this.tall.at, 3, 66) * this.size.at;
    }
    /** Half his width: what he loses in height he gains here. */
    get half(): number {
        return clamp(WIDE * sqrt(TALL / clamp(this.tall.at, 3, 66)), 16, 88) * 0.5 * this.size.at;
    }
    /** Whether any part of him still moves by itself. */
    get stirs(): boolean {
        return !this.springs.every((spring) => spring.rests) || this.feet.some((foot) => foot.swing >= 0) || this.drops.some((drop) => drop.r > 0) || [...this.props, ...this.marks].some((prop) => prop.used || prop.grown > 0.02) || this.hands.some((hand) => hand.used || hand.out > 0.02);
    }

    /* ---- Time ---- */

    /** `moved`: how far he went over the ground in this tick. */
    flow(seconds: number, moved: number): void {
        const speed = abs(moved) / seconds;
        if (this.dangle || !this.grounded) this.hang(seconds);
        else if (speed > 4 && this.lift.at > 0.2) this.stepAlong(moved, speed, seconds);
        else this.settle(seconds);

        // His weight: he can't be taller than the room he is in.
        if (this.roof < Infinity) {
            const most = max(4, this.roof - 2 - LEG * this.lift.at);
            if (this.tall.goal > most) this.tall.goal = most;
            if (this.tall.at > most) this.tall.at += (most - this.tall.at) * (1 - exp(-seconds * 40));
        }
        const h = seconds / 4;
        for (let i = 0; i < 4; i++) for (const spring of this.springs) spring.flow(h);

        for (const [i, hand] of this.hands.entries()) {
            hand.out += ((hand.used ? 1 : 0) - hand.out) * (1 - exp(-seconds * 26));
            if (!hand.used) {
                const { x, y } = this.shoulder(i as 0 | 1);
                hand.x += (x - hand.x) * (1 - exp(-seconds * 20));
                hand.y += (y - hand.y) * (1 - exp(-seconds * 20));
            }
            hand.used = false;
        }
        const { x, y } = this.middle;
        for (const prop of [...this.props, ...this.marks]) {
            prop.grown += ((prop.used ? 1 : 0) - prop.grown) * (1 - exp(-seconds * (prop.used ? 34 : 16)));
            if (!prop.used && prop.grown > 0.01) {
                // Not needed any more: it flows back into him.
                const near = 1 - exp(-seconds * 14);
                const { x: atX = x, y: atY = y } = prop.piece;
                prop.piece = { ...prop.piece, x: atX + (x - atX) * near, y: atY + (y - atY) * near };
            } else if (!prop.used) prop.grown = 0;
            prop.used = false;
        }
        for (const drop of this.drops) {
            if (drop.r <= 0) continue;
            if (drop.lies < 0) {
                drop.vy += 1500 * seconds;
                drop.x += drop.vx * seconds;
                drop.y += drop.vy * seconds;
                if (drop.vy > 0 && drop.y >= drop.floor - 1.6) Object.assign(drop, { y: drop.floor - 1.6, lies: 0 });
            } else {
                drop.lies += seconds;
                // They find their way home.
                if (drop.lies > 0.16) drop.x += sign(this.x - drop.x) * min(abs(this.x - drop.x), (60 + 420 * (drop.lies - 0.16)) * seconds);
                // Or dry up, when it is too far.
                const far = abs(this.x - drop.x);
                if (far < this.half * 0.7 || far > 120 || !this.grounded) drop.r = max(0, drop.r - 22 * seconds);
            }
        }
    }

    /* ---- His feet ---- */

    /** Where a foot belongs under him. Going somewhere he turns to his side, and they come closer together. */
    private hip(side: number): number {
        return (side ? 1 : -1) * (6.2 - 3 * this.goes);
    }

    private stepAlong(moved: number, speed: number, seconds: number): void {
        this.runs += (clamp((speed - 80) / 110) - this.runs) * (1 - exp(-seconds * 9));
        this.goes += (1 - this.goes) * (1 - exp(-seconds * 12));
        const stride = 21 + 0.14 * speed;
        const stands = 0.62 - 0.24 * this.runs;
        const way = sign(moved);
        this.phase = (this.phase + abs(moved) / stride) % 1;
        for (const [side, foot] of this.feet.entries()) {
            const at = (this.phase + side * 0.5) % 1;
            foot.y = this.y;
            if (at < stands) {
                foot.swing = -1;
                // The heel comes up before it leaves.
                foot.turn = way * 0.5 * ease((at / stands - 0.7) / 0.3) * (0.4 + this.runs);
                continue;
            }
            if (foot.swing < 0) foot.from = foot.x;
            foot.swing = (at - stands) / (1 - stands);
            const lands = this.x + this.hip(side) + way * (stride * stands) / 2;
            foot.x = foot.from + (lands - foot.from) * ease(foot.swing);
            foot.y -= (3.4 + 4 * this.runs) * sin(PI * foot.swing);
            foot.turn = way * (0.5 - foot.swing) * (0.7 + 0.5 * this.runs);
        }
    }

    /** He stopped: each foot takes its place, one after the other. */
    private settle(seconds: number): void {
        this.goes *= exp(-seconds * 10);
        this.runs *= exp(-seconds * 8);
        const busy = this.feet.some((foot) => foot.swing >= 0);
        for (const [side, foot] of this.feet.entries()) {
            const home = this.x + this.hip(side);
            foot.turn *= exp(-seconds * 20);
            // His feet are in: they go where he goes.
            if (this.legs.at < 0.15) Object.assign(foot, { x: home, y: this.y, swing: -1 });
            else if (foot.swing >= 0) {
                foot.swing = min(1, foot.swing + seconds / 0.15);
                foot.x += (home - foot.x) * clamp(seconds / max(seconds, (1 - foot.swing) * 0.15 + seconds));
                foot.y = this.y - 3 * sin(PI * foot.swing);
                if (foot.swing === 1) foot.swing = -1;
            } else {
                foot.y = this.y;
                if (abs(foot.x - home) > 1.6 && !busy && !this.feet.some((other) => other.swing >= 0)) foot.swing = 0;
            }
        }
    }

    /** Going up his feet come last, at the top he pulls them in, and coming down they are first. */
    private get trails(): number {
        const { vy } = this;
        return vy < 0 ? min(4, -vy * 0.009) : 7 * clamp((vy - 200) / 240) - 5 * arch(vy / 360);
    }
    /** Nothing under them: they swing after him. */
    private hang(seconds: number): void {
        const near = 1 - exp(-seconds * 32);
        for (const [side, foot] of this.feet.entries()) {
            const goal = this.dangle ? this.dangle(side ? 1 : -1) : { x: this.hip(side) * 0.9 - clamp(this.vx * 0.016, -5, 5) * (this.vy < 0 ? 1 : -0.5), y: this.trails };
            foot.x += (this.x + goal.x - foot.x) * near;
            foot.y += (this.y + goal.y - foot.y) * near;
            foot.turn += (clamp(this.vx * 0.0016, -0.6, 0.6) - foot.turn) * near;
            foot.swing = -1;
        }
    }

    /* ---- Where everything is ---- */

    /** A point of his body: so high over his feet and so far to the side, on the page. */
    private point(up: number, aside: number): { x: number; y: number } {
        const turn = this.tilt;
        return { x: this.x + aside * cos(turn) + up * sin(turn), y: this.y + this.hop.at + this.bob + aside * sin(turn) - up * cos(turn) };
    }
    /** Up over the leg that stands; when he runs, up between two steps. */
    private get bob(): number {
        const carries = this.goes * clamp(this.lift.at) * (this.grounded ? 1 : 0);
        return -carries * ((1 - this.runs) * 1.1 * cos(4 * PI * (this.phase - 0.31)) - this.runs * 2.6 * cos(4 * PI * (this.phase - 0.19)));
    }
    /** From one leg to the other, like a duckling. */
    private get roll(): number {
        return this.goes * clamp(this.lift.at) * (this.grounded ? 1 : 0) * (0.075 - 0.035 * this.runs) * cos(2 * PI * (this.phase - 0.31));
    }
    /** How far he leans. Flat as a puddle he can't. */
    private get tilt(): number {
        return (this.lean.at + this.roll) * clamp((this.tall.at - 6) / 14);
    }
    private shoulder(side: 0 | 1): { x: number; y: number } {
        return this.point(LEG * this.lift.at + this.height * 0.46, (side ? 1 : -1) * (this.half - 4) + this.sway.at * 0.4);
    }

    write(into: PageDrawing): void {
        const { height, half, size } = this;
        const [scale, up] = [size.at, LEG * this.lift.at * size.at];
        const own = this.face.posture;
        const tall = clamp(height * (1 + (own.squash - 1) * 0.8), 3, 70);
        const wide = half * (1 + (1 - own.squash) * 0.4);
        const turn = this.tilt + own.lean * 0.7;
        const aside = own.x * FACE * 1.4;
        const at = (h: number, s: number) => this.point(h - own.y * FACE * 1.4, s + aside);
        const piece = (i: number, { x = 0, y = 0, w = 0, h = 0, r = 0, turn: a = 0, bend = 0, taper = 0, star = 0 }: Piece, reach: number) => {
            into.boxes.set([x, y, w, h], i * 4);
            into.shapes.set([r, bend, cos(a), sin(a)], i * 4);
            into.forms.set([taper, star, 0, reach], i * 4);
        };
        const none = (i: number) => into.shapes.fill(0, i * 4, i * 4 + 4);

        // The drop: as round as it can be, and what is left of its height or width is straight.
        const round = min(wide, tall / 2);
        const sway = this.sway.at;
        const sits = clamp(1 - this.lift.at * 2.4) * (this.grounded && this.spin === 0 ? 1 : 0);
        piece(TRUNK, { ...at(up + tall / 2 + 2.6 * sits, sway * 0.4), w: wide - round, h: tall / 2 - round, r: round * 0.98, turn: turn + atan2(sway * 0.7, max(22, tall)), taper: 0.05 }, 9);
        piece(HEAD, { ...at(up + tall - round * 0.93, sway), w: (wide - round) * 0.7, r: round * 0.9, turn }, 9);
        // Sitting on something, a drop spreads at its foot.
        const foot = min(6, tall * 0.4) * sits;
        if (sits > 0.05) piece(FOOTING, { ...at(up + foot + 2, 0), w: max(0, wide * (0.92 + 0.1 * sits) - foot), r: foot, turn }, 12);
        else none(FOOTING);

        const out = clamp(this.legs.at * 1.3);
        for (const [i, foot] of this.feet.entries()) {
            if (out < 0.05) {
                none(LEGS + i);
                none(FEET + i);
                continue;
            }
            const from = at(up + round * 0.4, (i ? 1 : -1) * (6 - 3 * this.goes) * scale);
            const [x, y] = [foot.x + this.way * this.goes * 1.6, foot.y - 2.5 * scale];
            piece(FEET + i, { x, y, w: 2.5 * out * scale, r: 2.5 * out * scale, turn: foot.turn }, 3.5);
            piece(LEGS + i, stroke(from.x, from.y, foot.x, y, 2.3 * out * scale), 4.5);
        }
        for (const [i, hand] of this.hands.entries()) {
            if (hand.out < 0.03) {
                none(ARMS + i);
                continue;
            }
            const from = this.shoulder(i as 0 | 1);
            // Pulled long, an arm gets thin.
            const long = hypot(hand.x - from.x, hand.y - from.y);
            piece(ARMS + i, { ...stroke(from.x, from.y, hand.x, hand.y, (2.7 - 1.3 * clamp(long / 130)) * hand.out * scale), taper: 0.22 }, 4);
        }
        for (const [i, { piece: made, reach, grown }] of this.props.entries()) {
            if (grown < 0.03) none(PROPS + i);
            else piece(PROPS + i, { ...made, r: (made.r ?? 0) * grown }, reach);
        }
        for (const [i, drop] of this.drops.entries()) {
            if (drop.r <= 0) {
                none(DROPS + i);
                continue;
            }
            const fast = drop.lies < 0 ? min(3, hypot(drop.vx, drop.vy) * 0.006) : 0.8;
            piece(DROPS + i, { x: drop.x, y: drop.y, w: fast, r: drop.lies < 0 ? drop.r : drop.r * 0.75, turn: drop.lies < 0 ? atan2(drop.vy, drop.vx) : 0 }, 5);
        }

        this.writeFace(into, at, tall, turn, sway);
        for (const [i, { piece: made, grown }] of this.marks.entries()) {
            const k = BODY_PIECES + FACE_PIECES + i;
            if (grown < 0.03) none(k);
            else piece(k, { ...made, r: (made.r ?? 0) * grown }, 0);
        }
        into.from = this.from;
        into.to = this.to;
    }

    /** The face as the panel draws it, small, a little bolder, bent and pressed like the drop it is on. */
    private writeFace(into: PageDrawing, at: (up: number, aside: number) => { x: number; y: number }, tall: number, turn: number, sway: number): void {
        const face = this.faceIs;
        this.face.write(face);
        const scale = this.size.at;
        const shows = clamp(1 - this.hidden.at);
        // In a flat drop his eyes are flat too.
        const high = clamp((tall / scale - 4.5) / 27, 0.12, 1.12) * shows;
        const wide = min(1.3, 1 / sqrt(max(0.4, high)));
        const up = LEG * this.lift.at * scale + tall * (0.5 + 0.15 * clamp(tall / scale / TALL));
        const middle = at(up, 1.1 * scale + sway * 0.8);
        const rolled = turn + this.spin + 0.06;
        // Rolling, his face goes round the middle of the ball.
        const axis = at(LEG * this.lift.at * scale + tall / 2, sway * 0.5);
        const [dx, dy] = [middle.x - axis.x, middle.y - axis.y];
        const [fx, fy] = [axis.x + dx * cos(this.spin) - dy * sin(this.spin), axis.y + dx * sin(this.spin) + dy * cos(this.spin)];
        const s = FACE * scale;
        for (let i = 0; i < FACE_PIECES; i++) {
            const [k, to] = [i * 4, (BODY_PIECES + i) * 4];
            const r = face.shapes[k];
            const bent = abs(face.shapes[k + 1]) > 0.0015;
            const [x, y] = [face.boxes[k] * s * wide, face.boxes[k + 1] * s * (bent ? 1 : high)];
            const bold = BOLDER * scale * clamp(r / 8);
            into.boxes[to] = fx + x * cos(rolled) - y * sin(rolled);
            into.boxes[to + 1] = fy + x * sin(rolled) + y * cos(rolled);
            into.boxes[to + 2] = face.boxes[k + 2] * s;
            into.boxes[to + 3] = max(0, face.boxes[k + 3] * s * (bent ? 1 : high) - bold);
            into.shapes[to] = r > 0.2 ? (r * s + bold) * (0.4 + 0.6 * min(1, high * 1.6)) * (shows < 0.15 ? 0 : 1) : 0;
            // An arc must stay an arc for the painter, however small it is drawn.
            into.shapes[to + 1] = bent ? face.shapes[k + 1] / s : 0;
            const [c, n] = [face.shapes[k + 2], face.shapes[k + 3]];
            into.shapes[to + 2] = c * cos(rolled) - n * sin(rolled);
            into.shapes[to + 3] = n * cos(rolled) + c * sin(rolled);
            for (let j = 0; j < 4; j++) into.forms[to + j] = face.forms[k + j];
        }
        into.melt = max(0.6, face.melt * s * 0.8);
    }
}

/** A straight stroke from one point to another, for limbs and strings. It is `h` long, so that a taper makes its far end thick. */
export function stroke(x1: number, y1: number, x2: number, y2: number, r: number): Piece {
    const long = hypot(x2 - x1, y2 - y1);
    return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, h: long / 2, r, turn: atan2(y2 - y1, x2 - x1) - PI / 2 };
}

/** A line between two points of the same height, `half` to each side of `x`, that rises in its middle, or hangs when `rise` is under 0. */
export function bow(x: number, y: number, half: number, rise: number, r: number): Piece {
    if (abs(rise) < 0.4) return { x, y, w: half, r };
    const round = (half * half + rise * rise) / (2 * abs(rise));
    return { x, y: y - rise / 2, w: round * 2 * atan2(abs(rise), half), r, bend: sign(rise) / round };
}
/** A thin ring. */
export const ring = (x: number, y: number, round: number, r: number): Piece => ({ x, y, w: round * 3.2, r, bend: 1 / max(0.1, round) });
