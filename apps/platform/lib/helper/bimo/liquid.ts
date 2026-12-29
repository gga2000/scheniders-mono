/**
 * The liquid Bimo is made of: nine rounded pieces, each on springs. A move says
 * where every piece belongs (moods.ts, acts.ts), a spring takes it there, and
 * pieces that come close melt into one (components/helper/bimo-paint.ts draws
 * them). So any shape flows into any other, and no picture is ever swapped.
 *
 * Units are the drawing's own: 0,0 is the middle of the face, y grows downwards,
 * and at size 1 his open eyes are 150 tall. Pure numbers, no browser needed.
 */

export const PIECES = 9;
/** Pieces 0 and 1 are the eyes. The rest wait inside them until a move needs them. */
export const EYES = [0, 1] as const;

/** One piece. What is left out is 0. */
export type Piece = {
    /** Its middle. */
    x?: number;
    y?: number;
    /** Half the width and height of its straight part, and the roundness around that. No roundness: not there. */
    w?: number;
    h?: number;
    r?: number;
    /** Bent into an arc `w` long to each side: 1 / radius. Above 0 it is a hill, below 0 a bowl. */
    bend?: number;
    /** Radians, clockwise. */
    turn?: number;
    /** Fatter at the bottom (to 1) or at the top (to -1). */
    taper?: number;
    /** At 1 it is a star with five arms, `h` long. */
    star?: number;
    /** An eyelid: how much it covers, from the top (to 1) or from below (to -1), and its own turn. */
    lid?: number;
    tilt?: number;
};
/** The whole of him: moved from his place, pressed flat (below 1) or stretched tall (above 1), and leaning, in radians. */
export type Body = { x?: number; y?: number; squash?: number; lean?: number };

const PIECE = ["x", "y", "w", "h", "r", "bend", "turn", "taper", "star", "lid", "tilt"] as const satisfies (keyof Piece)[];
const FIELDS = PIECE.length;
const [X, Y, W, H, R, BEND, TURN, TAPER, STAR, LID, TILT] = PIECE.keys();
/** Of the whole face, kept after the pieces: how far apart pieces still melt, where its middle is in the room, its size, and the body. */
const [MELT, LEFT, TOP, SIZE, BODY_X, BODY_Y, SQUASH, LEAN, COUNT] = Array.from({ length: 9 }, (_, i) => PIECES * FIELDS + i);

/** Goals move sixty times a second; springs take four steps in each, or the quick ones would swing wider every step. */
export const TICK = 1 / 60;
const SPRING_STEPS = 4;
/** Not a spring: the value is simply there. For what nobody sees at that moment. */
export const AT_ONCE = Infinity;
/** The floor he is pressed against: the bottom of his open eyes. */
const FLOOR = 75;
/** A drop that flies faster than this, in units a second, stretches along its way. */
const SMEARS_FROM = 170;

const { sin, cos, abs, min, max, hypot, atan2, round, PI } = Math;

/** What the painter needs, piece by piece. */
export type Drawing = {
    /** Middle and half size. */
    boxes: Float32Array;
    /** Roundness, bend, and the turn as cos and sin. */
    shapes: Float32Array;
    /** Taper, star, lid and its tilt. */
    forms: Float32Array;
    melt: number;
};
export const emptyDrawing = (): Drawing => ({
    boxes: new Float32Array(PIECES * 4),
    shapes: new Float32Array(PIECES * 4),
    forms: new Float32Array(PIECES * 4),
    melt: 0,
});

export class Liquid {
    private readonly at = new Float64Array(COUNT);
    private readonly speed = new Float64Array(COUNT);
    private readonly goal = new Float64Array(COUNT);
    /** How quickly a value goes to its goal, and how much it swings there: 1 not at all, less more. */
    private readonly pull = new Float64Array(COUNT);
    private readonly calm = new Float64Array(COUNT);

    constructor() {
        this.set(SQUASH, 1, AT_ONCE);
        this.set(SIZE, 1, AT_ONCE);
        this.settle();
    }

    put(piece: number, goal: Piece, pull: number, calm = 0.55): void {
        const k = piece * FIELDS;
        PIECE.forEach((field, i) => this.set(k + i, goal[field] ?? 0, pull, calm));
        // The short way round, however often it turned before.
        this.at[k + TURN] -= 2 * PI * round((this.at[k + TURN] - this.goal[k + TURN]) / (2 * PI));
        // An arc that opens first gets short: straightened at full length it would be a long bar.
        if (!goal.bend && abs(this.at[k + BEND]) > 0.002 && pull !== AT_ONCE) this.set(k + W, goal.w ?? 0, pull * 2, 1);
    }

    melt(reach: number): void {
        this.set(MELT, reach, 12);
    }

    body({ x = 0, y = 0, squash = 1, lean = 0 }: Body, pull: number, calm: number): void {
        this.set(BODY_X, x, pull, calm);
        this.set(BODY_Y, y, pull, calm);
        this.set(LEAN, lean, pull, calm);
        // Jelly: it swings a few times whatever moves the rest.
        this.set(SQUASH, squash, max(pull, 19), min(calm, 0.3));
    }

    /** Where his middle goes in the room, and how big he is. */
    place(left: number, top: number, size: number, atOnce: boolean): void {
        this.set(LEFT, left, atOnce ? AT_ONCE : 11, 0.8);
        this.set(TOP, top, atOnce ? AT_ONCE : 11, 0.72);
        this.set(SIZE, size, atOnce ? AT_ONCE : 11, 0.72);
    }

    /** Never lower than `ground` in the room, with `reach` from his middle to his feet at size 1. */
    keepAbove(ground: number, reach: number): void {
        this.at[SIZE] = min(this.at[SIZE], ground / (2 * reach));
        this.at[TOP] = min(this.at[TOP], ground - reach * this.at[SIZE]);
    }

    /** Pushes the whole of him, in units a second, and `press`es him flatter. The springs bring him back. */
    kick(x: number, y: number, press: number): void {
        this.speed[BODY_X] += x;
        this.speed[BODY_Y] += y;
        this.speed[SQUASH] -= press;
    }

    /** Two pieces that look the same trade places, and nobody sees it. */
    swap(a: number, b: number): void {
        for (const values of [this.at, this.speed]) {
            for (let i = 0; i < FIELDS; i++) {
                const [one, other] = [a * FIELDS + i, b * FIELDS + i];
                [values[one], values[other]] = [values[other], values[one]];
            }
        }
    }

    /** Every value is where it belongs, at rest. */
    settle(): void {
        this.at.set(this.goal);
        this.speed.fill(0);
    }

    /** One tick or less. */
    flow(seconds: number): void {
        const h = seconds / SPRING_STEPS;
        for (let step = 0; step < SPRING_STEPS; step++) {
            for (let i = 0; i < COUNT; i++) {
                const pull = this.pull[i];
                if (pull === AT_ONCE) {
                    this.at[i] = this.goal[i];
                    this.speed[i] = 0;
                    continue;
                }
                this.speed[i] += (pull * pull * (this.goal[i] - this.at[i]) - 2 * this.calm[i] * pull * this.speed[i]) * h;
                this.at[i] += this.speed[i] * h;
            }
        }
    }

    x(piece: number): number {
        return this.at[piece * FIELDS + X];
    }
    y(piece: number): number {
        return this.at[piece * FIELDS + Y];
    }
    /** Whether it is an open eye now, an arc, or neither. */
    form(piece: number): "open" | "arc" | "other" {
        const k = piece * FIELDS;
        return abs(this.at[k + BEND]) > 0.004 ? "arc" : this.at[k + H] > 12 ? "open" : "other";
    }
    get size(): number {
        return max(0.01, this.at[SIZE]);
    }
    /** How the whole of him is moved, pressed and leaning at this moment. */
    get posture(): Required<Body> {
        return { x: this.at[BODY_X], y: this.at[BODY_Y], squash: this.at[SQUASH], lean: this.at[LEAN] };
    }
    /** A point in the room, in his own units from his middle. */
    toOwn(left: number, top: number): { x: number; y: number } {
        return { x: (left - this.at[LEFT]) / this.size, y: (top - this.at[TOP]) / this.size };
    }

    write(into: Drawing): void {
        const { at, size } = this;
        const squash = max(0.3, at[SQUASH]);
        const wide = 1 + (1 - squash) * 0.55;
        const lean = at[LEAN];
        for (let i = 0; i < PIECES; i++) {
            const k = i * FIELDS;
            const field = (f: number) => at[k + f];
            const arc = abs(field(BEND)) > 0.0015;
            const x = field(X) * wide;
            const y = FLOOR - (FLOOR - field(Y)) * squash;
            let turn = field(TURN) + lean;
            let [w, h, r] = [max(0, field(W)), max(0, field(H)), max(0, field(R))];
            if (!arc) {
                // Pressed, a piece keeps its size: what it loses in height it gains in width.
                const [halfW, halfH] = [(w + r) * wide, (h + r) * squash];
                r = min(r * wide, halfH);
                [w, h] = [halfW - r, halfH - r];
                const [vx, vy] = [this.speed[k + X] + this.speed[BODY_X], this.speed[k + Y] + this.speed[BODY_Y]];
                // His eyes lag behind their feet, and a flying drop is drawn out along its way.
                if (h > 12 && w < 4) turn -= max(-0.24, min(0.24, vx * 0.00032));
                else if (w + h < 3 && r > 2) {
                    const drawn = min(r * 0.8, max(0, hypot(vx, vy) - SMEARS_FROM) * 0.014);
                    if (drawn > 0) [w, h, r, turn] = [w + drawn, 0, r - drawn * 0.36, atan2(vy, vx)];
                }
            }
            into.boxes[i * 4] = at[LEFT] + (at[BODY_X] + x * cos(lean) - y * sin(lean)) * size;
            into.boxes[i * 4 + 1] = at[TOP] + (at[BODY_Y] + x * sin(lean) + y * cos(lean)) * size;
            into.boxes[i * 4 + 2] = w * size;
            into.boxes[i * 4 + 3] = h * size;
            into.shapes[i * 4] = r * size;
            into.shapes[i * 4 + 1] = field(BEND) / size;
            into.shapes[i * 4 + 2] = cos(turn);
            into.shapes[i * 4 + 3] = sin(turn);
            into.forms[i * 4] = field(TAPER);
            into.forms[i * 4 + 1] = max(0, min(1, field(STAR)));
            into.forms[i * 4 + 2] = max(-1, min(1, field(LID)));
            into.forms[i * 4 + 3] = field(TILT);
        }
        into.melt = max(1, at[MELT] * size);
    }

    private set(index: number, goal: number, pull: number, calm = 0.6): void {
        this.goal[index] = goal;
        this.pull[index] = pull;
        this.calm[index] = calm;
    }
}
