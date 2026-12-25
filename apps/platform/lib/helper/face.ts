/**
 * Bimo's face: two neon eyes made of liquid. The stage holds nine rounded
 * pieces. A mood says where each one belongs, a spring takes it there, and
 * pieces that come close melt into one (components/helper/bimo-face.tsx draws
 * them). So any mood flows into any other, and no picture is ever swapped.
 *
 * Units are the drawing's own: 0,0 is the middle of the face, y grows downwards,
 * and at size 1 his open eyes are 150 tall. Pure numbers, no browser needed.
 */

/** `read`: he follows words, yours while you type and his own while they come. */
export const MOODS = ["idle", "read", "listen", "think", "done", "sorry"] as const;
export type Mood = (typeof MOODS)[number];

export const PIECES = 9;
/** Pieces 0 and 1 are the eyes. The rest wait inside them until a mood needs them. */
const EYES = [0, 1] as const;

/** Of a piece: middle x and y, half width, half height, roundness, bend (1 / radius) and turn (radians). */
const FIELDS = 7;
/** Of the whole face, kept after the pieces: how far apart pieces still melt, middle x and y, size. */
const MELT = PIECES * FIELDS;
const FACE_X = MELT + 1;
const FACE_Y = MELT + 2;
const SIZE = MELT + 3;
const COUNT = MELT + 4;

/** Goals move sixty times a second; springs take four steps in each, or the quick ones would swing wider every step. */
const TICK = 1 / 60;
const SPRING_STEPS = 4;
/** Not a spring: the value is simply there. For what nobody sees at that moment. */
const AT_ONCE = Infinity;

/** Opening the panel wakes him, once it has slid in far enough to be seen. */
const WAKES_AT = 0.35;
/** How long he shows how it went before he is calm again. */
const SHOWN_FOR: Partial<Record<Mood, number>> = { done: 3.4, sorry: 7.2 };
/** After a key press his eyes stay on the words this long. */
const READS_FOR = 1.4;
/** From his middle to the end of an eye that springs open after a blink, at size 1. */
const REACH = 88;

const { sin, cos, PI, abs, exp, floor } = Math;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));

/** Where an eye looks in the calm mood, over a loop of 8.4 seconds: ahead, one side, the other, ahead. */
const LOOP = 8.4;
const BLINKS = [1.4, 3.32, 6.7, 6.98];
/** How long his eyes stay shut in one. */
const BLINK = 0.12;
const glance = (at: number) => (at < 1.5 ? 0 : at < 3.4 ? -1 : at < 5 ? 1 : 0);

export class Face {
    private readonly at = new Float64Array(COUNT);
    private readonly speed = new Float64Array(COUNT);
    private readonly goal = new Float64Array(COUNT);
    /** How quickly a value goes to its goal, and how much it swings there: 1 not at all, less more. */
    private readonly pull = new Float64Array(COUNT);
    private readonly calm = new Float64Array(COUNT);
    private mood: Mood = "idle";
    /** Seconds in this mood, and seconds alive. */
    private since = 0;
    private clock = 0;
    private readAt = -READS_FOR;
    /** How much he hears: 1 on a new word, fading to a murmur. */
    private heard = 0;
    private placed = false;
    private ground = Infinity;

    /** `rightToLeft`: which way his eyes follow a line of words. */
    constructor(private readonly rightToLeft = true) {
        // His eyes start shut (WAKES_AT).
        EYES.forEach((i) => this.put(i, i ? 58 : -58, 0, 19, 0, 8, 0, 0, AT_ONCE));
        for (let i = 2; i < PIECES; i++) this.put(i, i % 2 ? 58 : -58, 0, 0, 0, 0, 0, 0, AT_ONCE);
        this.set(MELT, 26, AT_ONCE);
        this.set(SIZE, 1, AT_ONCE);
        this.settle();
    }

    go(mood: Mood): void {
        if (mood === this.mood) return;
        this.mood = mood;
        this.since = 0;
    }

    /** Words moved: typed, or heard. How the last answer went is old news then. */
    notice(): void {
        if (this.mood in SHOWN_FOR) this.go("idle");
        this.readAt = this.clock;
        this.heard = 1;
    }

    /** Where the middle of the face goes, how big it is, and what his eyes never hang below. The first time he is simply there. */
    place(x: number, y: number, size: number, ground = Infinity): void {
        this.ground = ground;
        const pull = this.placed ? 11 : AT_ONCE;
        this.set(FACE_X, x, pull, 0.8);
        this.set(FACE_Y, y, pull, 0.72);
        this.set(SIZE, size, pull, 0.72);
        if (!this.placed) this.settle();
        this.placed = true;
        this.keepAbove();
    }

    step(seconds: number): void {
        for (let left = seconds; left > 1e-9; left -= TICK) this.tick(Math.min(left, TICK));
    }

    /** One still pose for the mood, for people who asked their device for less motion. */
    still(mood: Mood): void {
        this.mood = mood;
        this.since = STILL_AT[mood];
        this.clock = STILL_CLOCK;
        this.readAt = -READS_FOR;
        this.heard = 1;
        // Twice: some pieces (a tear) go by where the eyes are, and the first time brings the eyes.
        for (let i = 0; i < 2; i++) {
            this.aim();
            this.settle();
        }
    }

    /** What the drawing needs: middle and half size of each piece; its roundness, bend, and turn as cos and sin; and the melt. */
    write(boxes: Float32Array, shapes: Float32Array): number {
        const { at } = this;
        const size = Math.max(0.01, at[SIZE]);
        for (let i = 0; i < PIECES; i++) {
            const k = i * FIELDS;
            boxes[i * 4] = at[FACE_X] + at[k] * size;
            boxes[i * 4 + 1] = at[FACE_Y] + at[k + 1] * size;
            boxes[i * 4 + 2] = Math.max(0, at[k + 2]) * size;
            boxes[i * 4 + 3] = Math.max(0, at[k + 3]) * size;
            shapes[i * 4] = Math.max(0, at[k + 4]) * size;
            shapes[i * 4 + 1] = at[k + 5] / size;
            shapes[i * 4 + 2] = cos(at[k + 6]);
            shapes[i * 4 + 3] = sin(at[k + 6]);
        }
        return Math.max(1, at[MELT] * size);
    }

    private tick(seconds: number): void {
        this.since += seconds;
        this.clock += seconds;
        this.heard = Math.max(0, this.heard - seconds / 0.9);
        if (this.since > (SHOWN_FOR[this.mood] ?? Infinity)) this.go("idle");
        this.aim();
        const h = seconds / SPRING_STEPS;
        for (let k = 0; k < SPRING_STEPS; k++) {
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
        this.keepAbove();
    }

    /** A card takes his room in one go, faster than a spring: it pushes him up and squeezes him, and he is never drawn over it. */
    private keepAbove(): void {
        this.at[SIZE] = Math.min(this.at[SIZE], this.ground / (2 * REACH));
        this.at[FACE_Y] = Math.min(this.at[FACE_Y], this.ground - REACH * this.at[SIZE]);
    }

    private settle(): void {
        this.at.set(this.goal);
        this.speed.fill(0);
    }

    private set(index: number, goal: number, pull: number, calm = 0.6): void {
        this.goal[index] = goal;
        this.pull[index] = pull;
        this.calm[index] = calm;
    }

    private put(piece: number, x: number, y: number, halfW: number, halfH: number, round: number, bend: number, turn: number, pull: number, calm = 0.55): void {
        [x, y, halfW, halfH, round, bend, turn].forEach((goal, field) => this.set(piece * FIELDS + field, goal, pull, calm));
    }

    /** A round drop. */
    private drop(piece: number, x: number, y: number, radius: number, pull: number, calm = 0.55): void {
        this.put(piece, x, y, 0, 0, radius, 0, 0, pull, calm);
    }

    /** Pieces this mood has no use for go back inside the eyes. */
    private hideFrom(first: number): void {
        for (let i = first; i < PIECES; i++) this.drop(i, this.at[(i % 2) * FIELDS], this.at[(i % 2) * FIELDS + 1], 0, 60, 1);
    }

    private aim(): void {
        if (this.mood === "idle") {
            if (this.clock - this.readAt < READS_FOR) this.read();
            else this.idle();
        } else this[this.mood]();
    }

    /** Calm: breathes, looks around, blinks. */
    private idle(): void {
        const at = this.clock % LOOP;
        const look = glance(at);
        // From any other mood by way of a blink: a happy eye that only straightens looks broken on the way.
        const shut = this.clock < WAKES_AT || this.since < BLINK || BLINKS.some((blink) => at > blink && at < blink + BLINK);
        for (const i of EYES) {
            const x = (i ? 58 : -58) + look * 27;
            const y = 3 * sin(this.clock * 1.3 + i * 0.7);
            const breath = sin(this.clock * 1.9 + i * 1.6);
            // The eye on the side he looks to goes first.
            if (shut) this.put(i, x, y, 19, 0, 8, 0, 0.03 * look, 48, 0.9);
            else this.put(i, x, y, 0, 48 + 3 * breath, 27 - 1.2 * breath, 0, 0.03 * look, i === (look < 0 ? 0 : 1) ? 17 : 14, 0.46);
        }
        this.hideFrom(2);
        this.set(MELT, 26, 12);
    }

    /** Eyes down on the words: along the line, then back for the next one. */
    private read(): void {
        const along = (this.clock % 1.5) / 1.5;
        const x = (this.rightToLeft ? 1 : -1) * (22 - 44 * along);
        const shut = this.clock % 4.5 < BLINK;
        for (const i of EYES) this.put(i, (i ? 56 : -56) + x, 20, shut ? 18 : 0, shut ? 0 : 34, shut ? 8 : 25, 0, 0, shut ? 48 : 15, shut ? 0.9 : 0.62);
        this.hideFrom(2);
        this.set(MELT, 24, 12);
    }

    /** Five bars that move like a voice, higher with every word he catches. */
    private listen(): void {
        const loud = 0.34 + 0.66 * ease(this.heard * 1.6);
        [0, 1, 2, 3, 4].forEach((i) => {
            // The eyes become the bars beside the middle; the outer two stay lower.
            const place = [-1, 1, 0, -2, 2][i];
            const high = voice(this.clock, place + 2) * loud * (abs(place) === 2 ? 0.72 : 1);
            this.put(i, place * 51, 0, 0, 5 + 62 * high, 15.5 + 1.5 * high, 0, 0, 22, 0.5);
        });
        this.hideFrom(5);
        this.set(MELT, 16, 12);
    }

    /** The eyes melt into one drop, churn, and part again. */
    private think(): void {
        const round = 2.5;
        const at = (this.since % round) / round;
        const one = 1 - ease((at - 0.3) / 0.16) + ease((at - 0.86) / 0.12);
        const turn = floor(this.since / round) * PI + PI * ease((at - 0.3) / 0.7) + one * this.clock * 3.1;
        for (const i of EYES) {
            const far = 60 * (1 - one) + 17 * one;
            this.drop(i, cos(turn + i * PI) * far, sin(turn + i * PI) * far * 0.8, 25 + 5 * one, 20, 0.6);
        }
        for (let i = 2; i < 5; i++) {
            const a = i * 2.1 - this.clock * 2.6;
            const far = 22 + 9 * sin(this.clock * 4.1 + i * 2);
            if (one > 0.5) this.drop(i, cos(a) * far, sin(a) * far, 24, 16, 0.5);
            else this.drop(i, this.at[(i % 2) * FIELDS], this.at[(i % 2) * FIELDS + 1], 6, 16, 0.8);
        }
        // Two small drops go round the whole time.
        for (const i of [5, 6]) {
            const a = this.clock * 1.9 + i * PI;
            const far = 74 + 8 * sin(this.clock * 2.3 + i);
            this.drop(i, cos(a) * far, sin(a) * far * 0.82, 8.5, 14, 0.7);
        }
        this.hideFrom(7);
        this.set(MELT, 36, 12);
    }

    /** Found it: one squeeze, then happy eyes that hop, and drops that fly. */
    private done(): void {
        const at = this.since - 0.17;
        if (at < 0) {
            for (let i = 0; i < PIECES; i++) this.put(i, ((i % 3) - 1) * 9, 12, 8, 0, i < 2 ? 32 : 12, 0, 0, 30, 0.8);
            this.set(MELT, 34, 12);
            return;
        }
        const hop = at < 1.75 ? -17 * abs(sin((PI * at) / 0.58)) * exp(-0.5 * at) : 0;
        for (const i of EYES) this.put(i, i ? 62 : -62, 2 + hop, 42, 0, 13, 0.0275, 0, 21, 0.42);
        if (at < 0.95) SPARKS.forEach(([x, y], j) => this.drop(2 + j, x * at, y * at + 490 * at * at, 10 * clamp((0.95 - at) / 0.3), 90, 1));
        this.hideFrom(at < 0.95 ? 2 + SPARKS.length : 2);
        this.set(MELT, 20, 12);
    }

    /** Nothing there: he looks for it, and one tear gathers, lets go and lands. */
    private sorry(): void {
        const at = this.since % 3.6;
        const look = at < 1.7 ? -1 : 1;
        const shut = at > 1.62 && at < 1.76;
        for (const i of EYES) {
            const side = i ? 1 : -1;
            const y = 14 + 3 * sin(this.clock * 1.6);
            this.put(i, side * 55 + look * 11, y, shut ? 14 : 0, shut ? 0 : 25, shut ? 8 : 23, 0, side * -0.32, shut ? 44 : 12, shut ? 0.9 : 0.6);
        }
        const tear = (this.since + 0.2) % 3.6;
        const x = this.at[0] - 12;
        const y = this.at[1] + 34;
        const loose = tear - 1.25;
        const fallen = loose < 0 ? 24 * ease(tear / 1.25) : 24 + 30 * loose + 560 * loose * loose;
        if (tear < 0.1) this.drop(2, x, y - 14, 0, AT_ONCE);
        else if (fallen < 96) this.put(2, x, y + fallen - 14, 0, loose > 0 ? 6 : 0, 6 + 5.5 * ease(tear / 1.1), 0, 0, 70, 1);
        else {
            // It lands, spreads and dries at once: one that stays looks like a stray line.
            const wet = clamp((2 - tear) / 0.4);
            this.put(2, this.at[2 * FIELDS], y + 82, 15 * wet, 0, 4.5 * wet, 0, 0, 46, 1);
        }
        this.hideFrom(3);
        this.set(MELT, 24, 12);
    }
}

/** How fast each drop leaves when he found it: sideways and up. */
const SPARKS = [
    [-235, -330],
    [-120, -430],
    [8, -470],
    [135, -410],
    [240, -320],
] as const;

/** The moment of each mood that says the most in one picture. */
const STILL_AT: Record<Mood, number> = { idle: 1, read: 0, listen: 0, think: 0, done: 3, sorry: 1.2 };
/** Awake, between two blinks, looking ahead. */
const STILL_CLOCK = 1;

/** A voice's height, 0 to 1: beats of two speeds, so it never looks like a loop. */
function voice(clock: number, bar: number): number {
    const beat = 0.7 + 0.3 * sin(clock * 3.1) * sin(clock * 1.27 + 1);
    return clamp((0.5 + 0.5 * sin(clock * (9 + bar * 1.7) + bar * 2.3) * cos(clock * (4.3 + bar * 0.6) + bar)) * beat * 1.25);
}
