/**
 * Bimo himself, moment by moment. The conversation sets his mood, a person's
 * pointer and finger reach him, and in between he lives on his own: he looks
 * around, blinks, gets bored, plays and falls asleep. Each thing he does is a
 * Move (moods.ts, acts.ts) played on the liquid (liquid.ts).
 */
import { ACTS, PLAY, pushFrom, type Act, type Game } from "./acts";
import { AT_ONCE, EYES, Liquid, PIECES, TICK, type Body, type Drawing, type Piece } from "./liquid";
import { MOODS, type Mood } from "./moods";
import { clamp, type Move, type Stage } from "./stage";

/** From his middle to the lowest an open eye gets, looking down, at size 1. */
const REACH = 104;
/** His eyes sit on a ball: how far it is from its middle to them, and how far apart they are on it (radians from the front). */
const BALL = 100;
const APART = 0.62;

/** How long his eyes stay shut in a blink. */
const BLINK = 0.12;
/** After a key press his eyes stay on the words this long, and on a pointer that rests a little longer. */
const READS_FOR = 1.4;
const WATCHES_FOR = 2.2;
/** Where nothing goes on that a typed word would interrupt. */
const READS_IN: readonly Mood[] = ["idle", "wait", "wary"];
/** Left alone and calm this long, he starts to play; and, much later, falls asleep. */
const PLAYS_AFTER = 5;
const SLEEPS_AFTER = 50;
/** Smaller than this he sits beside a long answer, and keeps still there. */
const PLAYS_FROM_SIZE = 0.6;
/** So many pokes in so many seconds make him dizzy. */
const POKES = 4;
const POKED_WITHIN = 3.2;
/** A finger that moves this far pulls instead of poking. */
const PULLS_FROM = 16;
/** And this far from side to side is a stroke. */
const STROKE = 30;

/** So long his eyes go on swinging after a blink or a look somewhere else. */
const SETTLES = 0.8;
/** Awake, between two blinks, looking ahead: the moment of every still picture. */
const STILL_CLOCK = 1;

export class Face implements Stage {
    clock = 0;
    luck = 0.5;
    loud = 0.34;
    readonly start: 1 | -1;
    finger = { x: 0, y: 0, fromX: 0, fromY: 0 };

    private readonly liquid = new Liquid();
    private readonly random: () => number;
    private mood: Mood = "idle";
    /** What the conversation asked for while he could not be cut short. */
    private next: Mood | null = null;
    private act: Act | null = null;
    /** The face someone else gave him, for as long as he has nothing of his own to show. */
    private worn: Move | null = null;
    /** Seconds in this mood, in this act, and in the tick before. */
    private moodFor = 0;
    private actFor = 0;
    private before = 0;
    /** Which pieces this moment uses. */
    private readonly used = new Array<boolean>(PIECES).fill(false);
    private bodyIs: { goal: Body; pull: number; calm: number } = REST;

    private yaw = 0;
    private pitch = 0;
    private glance = { yaw: 0, pitch: 0, until: 1.5 };
    private blinkAt = 0.7;
    /** When something of his face last began to move. */
    private movedAt = 0;
    private pointer = { x: 0, y: 0, at: -Infinity, way: 0, run: 0, turns: 0 };
    private pokes: number[] = [];

    private readAt = -Infinity;
    /** A word he just caught: 1, fading to a murmur. */
    private caught = 0;
    /** The real loudness, where the browser tells it. */
    private level: number | null = null;
    private stirredAt = 0;
    private playsAt = PLAYS_AFTER;
    private bag: Game[] = [];

    private placed = false;
    private ground = Infinity;

    /**
     * `rightToLeft`: which way his eyes follow a line of words. The same `seed`
     * makes him do the same things. `led`: someone else decides when he plays,
     * sleeps and looks somewhere (page/bimo.ts); left alone he only blinks.
     */
    constructor(rightToLeft = true, seed = Math.floor(Math.random() * 2 ** 32), private readonly led = false) {
        this.start = rightToLeft ? 1 : -1;
        this.random = randomFrom(seed);
        this.aim();
        this.liquid.settle();
    }

    /* ---- What reaches him ---- */

    go(mood: Mood): void {
        // What goes on, goes on. What lasts a moment happens again: a second change was made.
        if (mood === (this.next ?? this.mood) && !("lasts" in MOODS[mood])) return;
        this.next = mood;
        this.stir();
    }

    /** His eyes go there for so many seconds, in radians from straight ahead: right and down are above 0. */
    lookAt(yaw: number, pitch: number, seconds: number): void {
        // A big turn of the head goes with a blink.
        if (Math.abs(yaw - this.glance.yaw) > 0.5) this.blinkAt = Math.min(this.blinkAt, this.clock);
        if (yaw !== this.glance.yaw || pitch !== this.glance.pitch) this.movedAt = this.clock;
        this.glance = { yaw, pitch, until: this.clock + seconds };
    }

    /** Something he does right now, for a moment. */
    do(act: Act): void {
        this.act = act;
        this.actFor = 0;
        this.before = -1;
        this.luck = this.random();
    }

    /** How he looks while his body does something (page/looks.ts). Null: as he likes. */
    wear(look: Move | null): void {
        if (look !== this.worn) this.movedAt = this.clock;
        this.worn = look;
    }

    /** Words moved: typed, or heard. How the last answer went is old news then, and so is a game. */
    notice(): void {
        this.stir();
        if ("lasts" in MOODS[this.mood]) this.begin("idle");
        if (PLAY.some((game) => game === this.act)) this.act = null;
        this.readAt = this.clock;
        this.caught = 1;
    }

    /** How loud the voice is, 0 to 1. Without it he moves with the words. */
    hear(level: number | null): void {
        this.level = level;
    }

    /** The pointer moved, over him or anywhere else: he looks at it. */
    watch(left: number, top: number): void {
        const { x, y } = this.liquid.toOwn(left, top);
        const { pointer } = this;
        const moved = x - pointer.x;
        this.stir();
        if (this.isOn(x, y) && this.clock - pointer.at < 0.4) {
            const turned = moved * pointer.way < 0;
            if (turned && pointer.run > STROKE) pointer.turns++;
            pointer.run = turned ? Math.abs(moved) : pointer.run + Math.abs(moved);
        } else pointer.turns = 0;
        if (moved !== 0) pointer.way = Math.sign(moved);
        Object.assign(pointer, { x, y, at: this.clock });
        // Twice to and fro: someone strokes him.
        if (pointer.turns >= 2 && !this.held) {
            this.finger = { ...this.finger, x, y };
            if (this.act === "petted") this.actFor = Math.min(this.actFor, 0.4);
            else this.do("petted");
        }
    }

    /** A finger comes down. False when it is not on him. */
    press(left: number, top: number): boolean {
        const { x, y } = this.liquid.toOwn(left, top);
        if (!this.isOn(x, y)) return false;
        this.stir();
        this.finger = { x, y, fromX: x, fromY: y };
        this.do("held");
        return true;
    }

    drag(left: number, top: number): void {
        if (!this.held) return;
        const { x, y } = this.liquid.toOwn(left, top);
        this.finger = { ...this.finger, x, y };
        if (this.act === "held" && Math.hypot(x - this.finger.fromX, y - this.finger.fromY) > PULLS_FROM) this.do("pulled");
    }

    release(): void {
        if (!this.held) return;
        if (this.act === "pulled") return this.do("released");
        this.pokes = [...this.pokes.filter((at) => this.clock - at < POKED_WITHIN), this.clock];
        this.liquid.kick(170 * pushFrom(this.finger.x), -120, -4);
        if (this.pokes.length < POKES) return this.do("tickle");
        this.pokes = [];
        this.do("dizzy");
    }

    private get held(): boolean {
        return this.act === "held" || this.act === "pulled";
    }
    private isOn(x: number, y: number): boolean {
        return Math.abs(x) < 118 && Math.abs(y) < 100;
    }
    /** Whether the pointer is over him, for the cursor. */
    isUnder(left: number, top: number): boolean {
        const { x, y } = this.liquid.toOwn(left, top);
        return this.isOn(x, y);
    }

    /** Where the middle of the face goes, how big it is, and what his eyes never hang below. The first time he is simply there. */
    place(left: number, top: number, size: number, ground = Infinity): void {
        this.ground = ground;
        this.liquid.place(left, top, size, !this.placed);
        if (!this.placed) this.liquid.settle();
        this.placed = true;
        this.liquid.keepAbove(ground, REACH);
    }

    /* ---- What he shows ---- */

    step(seconds: number): void {
        for (let left = seconds; left > 1e-9; left -= TICK) this.tick(Math.min(left, TICK));
    }

    /** One still pose for the mood, for people who asked their device for less motion. */
    still(mood: Mood): void {
        this.mood = mood;
        this.next = this.act = null;
        this.moodFor = MOODS[mood].still;
        this.clock = STILL_CLOCK;
        this.luck = 0.5;
        this.glance = { yaw: 0, pitch: 0, until: Infinity };
        this.blinkAt = Infinity;
        this.loud = 1;
        // Twice: some pieces (a tear) go by where the eyes are, and the first time brings the eyes.
        for (let i = 0; i < 2; i++) {
            this.aim();
            this.liquid.settle();
        }
    }

    write(into: Drawing): void {
        this.liquid.write(into);
    }
    /** How he moves, presses and leans as a whole, for a body that follows his face. */
    get posture(): Required<Body> {
        return this.liquid.posture;
    }
    /** What he does of himself right now, and what he shows. */
    get doing(): { act: Act | null; mood: Mood } {
        return { act: this.act, mood: this.mood };
    }
    /** Seconds until something of his face moves by itself: 0 while it does. */
    get rests(): number {
        if (this.act || this.mood !== "idle" || this.reading || this.clock - this.movedAt < SETTLES) return 0;
        return Math.max(0, Math.min(this.blinkAt, this.glance.until) - this.clock);
    }
    /** Ends what he does of himself. */
    stop(): void {
        this.act = null;
    }

    private tick(seconds: number): void {
        this.clock += seconds;
        this.moodFor += seconds;
        this.actFor += seconds;
        this.caught = Math.max(0, this.caught - seconds / 0.9);
        const murmur = 0.34 + 0.66 * clamp(this.caught * 1.6);
        this.loud += ((this.level ?? murmur) - this.loud) * (1 - Math.exp(-seconds * 18));

        this.moveOn();
        this.lookAround();
        if (this.clock >= this.blinkAt) this.movedAt = this.clock;
        if (this.clock > this.blinkAt + BLINK) this.blinkAt = this.clock + (this.random() < 0.18 ? 0.16 : 1.6 + 3.9 * this.random());
        this.aim();
        this.liquid.flow(seconds);
        this.liquid.keepAbove(this.ground, REACH);
    }

    /** Ends what is over, takes up what was asked for, and finds something to do when nothing is. */
    private moveOn(): void {
        if (this.act && this.actFor > (this.acts?.lasts ?? Infinity)) this.act = null;
        const busy = this.actFor < (this.acts?.hold ?? 0) || (!this.act && this.moodFor < ((MOODS[this.mood] as Move).hold ?? 0));
        if (this.next && !busy && !this.held) this.begin(this.next);
        if (this.moodFor > ((MOODS[this.mood] as Move).lasts ?? Infinity)) this.begin("idle");

        if (this.led || this.act || this.mood !== "idle" || this.reading) return;
        if (this.clock - this.stirredAt > SLEEPS_AFTER) this.do("sleep");
        else if (this.clock > this.playsAt && this.clock - this.stirredAt > PLAYS_AFTER && this.liquid.size > PLAYS_FROM_SIZE) {
            if (this.bag.length === 0) this.bag = shuffled(PLAY, this.random);
            const game = this.bag.pop() ?? "wink";
            this.do(game);
            this.playsAt = this.clock + ACTS[game].lasts + 6 + 7 * this.random();
        }
    }

    private begin(mood: Mood): void {
        this.mood = mood;
        this.next = this.act = null;
        this.moodFor = 0;
        this.before = -1;
        this.luck = this.random();
        if (mood === "idle") {
            this.blinkAt = this.clock;
            this.glance = { yaw: 0, pitch: 0, until: this.clock + 1.2 };
            this.playsAt = Math.max(this.playsAt, this.clock + PLAYS_AFTER);
        }
    }

    private stir(): void {
        this.stirredAt = this.clock;
        if (this.act === "sleep") this.do("startle");
    }

    private get acts(): Move | null {
        return this.act && ACTS[this.act];
    }
    private get reading(): boolean {
        return READS_IN.includes(this.mood) && this.clock - this.readAt < READS_FOR;
    }

    /** At a pointer that moves, or at whatever he likes: mostly at you, sometimes past you, sometimes down at the words. */
    private lookAround(): void {
        const { pointer, glance, random } = this;
        if (this.clock - pointer.at < WATCHES_FOR) {
            const [yaw, pitch] = [0.44 * soft(pointer.x / 250), 0.38 * soft(pointer.y / 210)];
            // A big turn of the head goes with a blink.
            if (Math.abs(yaw - glance.yaw) > 0.45) this.blinkAt = Math.min(this.blinkAt, this.clock);
            this.glance = { yaw, pitch, until: this.clock + 0.4 };
        } else if (this.clock > glance.until) {
            this.movedAt = this.clock;
            const luck = random();
            const near = () => (random() - 0.5) * 0.09;
            const until = this.clock + 0.5 + 2 * random();
            if (luck < 0.35) this.glance = { yaw: clamp(glance.yaw + near(), -0.4, 0.4), pitch: clamp(glance.pitch + near(), -0.3, 0.34), until };
            else if (luck < 0.65) this.glance = { yaw: near(), pitch: near(), until: until + 0.7 };
            else if (luck < 0.76) this.glance = { yaw: near(), pitch: 0.3, until };
            else this.glance = { yaw: (random() < 0.5 ? -1 : 1) * (0.24 + 0.16 * random()), pitch: (random() - 0.6) * 0.3, until };
            if (Math.abs(this.glance.yaw - glance.yaw) > 0.3 && random() < 0.5) this.blinkAt = Math.min(this.blinkAt, this.clock);
        }
        this.yaw = this.glance.yaw;
        this.pitch = this.glance.pitch;
    }

    private aim(): void {
        const worn = this.mood === "idle" && !this.reading ? this.worn : null;
        const move: Move = this.acts ?? worn ?? MOODS[this.reading ? "read" : this.mood];
        const t = this.act ? this.actFor : this.moodFor;
        this.used.fill(false);
        this.bodyIs = REST;
        this.liquid.melt(26);
        move.play(this, t);
        this.before = t;
        for (let i = 0; i < PIECES; i++) if (!this.used[i]) this.liquid.put(i, { x: this.x(i % 2), y: this.y(i % 2) }, 60, 1);
        this.liquid.body(this.bodyIs.goal, this.bodyIs.pull, this.bodyIs.calm);
    }

    /* ---- The stage his moves play on ---- */

    put(piece: number, goal: Piece, pull = 20, calm = 0.55): void {
        this.used[piece] = true;
        this.liquid.put(piece, goal, pull, calm);
    }
    jump(piece: number, goal: Piece): void {
        this.put(piece, goal, AT_ONCE);
    }
    melt(reach: number): void {
        this.liquid.melt(reach);
    }
    body(goal: Body, pull = 14, calm = 0.55): void {
        this.bodyIs = { goal, pull, calm };
    }
    kick(x: number, y: number, press: number): void {
        this.liquid.kick(x, y, press);
    }
    look(yaw: number, pitch: number): void {
        this.yaw = yaw;
        this.pitch = pitch;
    }
    passes(second: number): boolean {
        const t = this.act ? this.actFor : this.moodFor;
        return this.before < second && t >= second;
    }
    x(piece: number): number {
        return this.liquid.x(piece);
    }
    y(piece: number): number {
        return this.liquid.y(piece);
    }
    swapEyes(): void {
        this.liquid.swap(0, 1);
    }

    eyes(shape: Piece | ((side: -1 | 1) => Piece), pull = 14, calm = 0.46): void {
        // In an act his lids are part of the play.
        const blinks = !this.act && this.clock >= this.blinkAt && this.clock < this.blinkAt + BLINK;
        const [bent, open] = (["arc", "open"] as const).map((form) => EYES.some((i) => this.liquid.form(i) === form));
        for (const i of EYES) {
            const side = i ? 1 : -1;
            const { x = 0, y = 0, w = 0, h = 0, r = 0, bend = 0, ...rest } = typeof shape === "function" ? shape(side) : shape;
            // The ball turns: an eye that goes towards its edge gets narrower, the other one comes to the front.
            const near = Math.cos(side * APART + this.yaw) / Math.cos(APART);
            const place = { x: BALL * Math.sin(side * APART + this.yaw) + x, y: 70 * Math.sin(this.pitch) + y };
            const opens = !bend && !rest.star && h > 8;
            // By way of a shut lid: an open eye that only bends looks broken on the way.
            if (opens ? blinks || bent : bend && open) this.put(i, { ...place, w: 19 * near, r: 8, turn: rest.turn }, 48, 0.9);
            else {
                const tall = (h + r) * (1 + 0.1 * (near - 1)) * Math.cos(this.pitch * 0.8);
                const round = h > 0 ? r * near : r;
                // The eye on the side he looks to goes first.
                this.put(i, { ...place, w: w * near, h: h > 0 ? Math.max(0, tall - round) : 0, r: round, bend: bend / near, ...rest }, side * this.yaw > 0 ? pull * 1.2 : pull, calm);
            }
        }
    }
}

const REST = { goal: {}, pull: 13, calm: 0.5 };

/** Grows with n but never past 1. */
const soft = (n: number) => n / Math.hypot(1, n);

/** Numbers from 0 to 1 that look like chance but are the same for the same seed (mulberry32). */
function randomFrom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let n = Math.imul(state ^ (state >>> 15), 1 | state);
        n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
        return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32;
    };
}

function shuffled<T>(from: readonly T[], random: () => number): T[] {
    const list = [...from];
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}
