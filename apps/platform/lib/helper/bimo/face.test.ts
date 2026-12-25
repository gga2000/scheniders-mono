import { describe, expect, it } from "vitest";
import { ACTS, PLAY, type Act } from "./acts";
import { Face } from "./face";
import { emptyDrawing, PIECES } from "./liquid";
import { MOODS, type Mood } from "./moods";

const FRAME = 1 / 60;
/** The panel is 440 wide, and he is at most 1.35 big in it (components/helper/bimo-face.tsx). */
const HALF_A_PANEL = 220 / 1.35;
const EVERY_MOOD = Object.keys(MOODS) as Mood[];
const EVERY_ACT = Object.keys(ACTS) as Act[];
const LASTING = EVERY_MOOD.filter((mood) => "lasts" in MOODS[mood]);
type Shown = { x: number; y: number; round: number; reach: number; wide: number; bend: number; star: number; lid: number };

/** The pieces that show, as the drawing gets them, with the face at 0,0 and size 1. */
function look(face: Face): { pieces: Shown[]; numbers: number[] } {
    const drawing = emptyDrawing();
    face.write(drawing);
    const { boxes, shapes, forms, melt } = drawing;
    const pieces = Array.from({ length: PIECES }, (_, i) => {
        const [x, y, halfW, halfH] = boxes.slice(i * 4);
        const [round, bend, cos, sin] = shapes.slice(i * 4);
        const [, star, lid] = forms.slice(i * 4);
        // A bent stroke is narrower than its line is long: it goes round a circle.
        const angle = Math.min(halfW * Math.abs(bend), Math.PI);
        const [w, h] = angle < 0.01 ? [halfW, halfH] : [Math.sin(Math.min(angle, Math.PI / 2)) / Math.abs(bend), (1 - Math.cos(angle)) / 2 / Math.abs(bend)];
        return { x, y, round, bend, star, lid, reach: Math.hypot(w, h) + round, wide: Math.abs(w * cos) + Math.abs(h * sin) + round };
    });
    return { pieces: pieces.filter((piece) => piece.round > 0.2), numbers: [...boxes, ...shapes, ...forms, melt] };
}
function awake(seed = 1): Face {
    const face = new Face(true, seed);
    face.place(0, 0, 1);
    face.step(1);
    return face;
}
/** Half height of his left eye. */
const open = (face: Face) => look(face).pieces[0].reach;
const middle = (face: Face) => {
    const [a, b] = look(face).pieces;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};
/** Steps frame by frame, and says what `see` saw in each. */
function film<T>(face: Face, seconds: number, see: (face: Face, second: number) => T): T[] {
    return Array.from({ length: Math.round(seconds / FRAME) }, (_, i) => {
        face.step(FRAME);
        return see(face, i * FRAME);
    });
}

describe("Bimo's face", () => {
    it.each(EVERY_MOOD)("stays whole while %s, however long it lasts", (mood) => {
        const face = awake();
        face.go(mood);
        film(face, 30, (_, second) => {
            if (mood === "listen" && Math.round(second / FRAME) % 23 === 0) face.notice();
            const { pieces, numbers } = look(face);
            expect(numbers.every(Number.isFinite)).toBe(true);
            expect(pieces.length).toBeGreaterThanOrEqual(2);
            // The first two are his eyes, and they never leave. What flies off him may.
            for (const eye of pieces.slice(0, 2)) expect(Math.abs(eye.x) + eye.wide).toBeLessThan(HALF_A_PANEL);
        });
    });

    it.each(EVERY_ACT.filter((act) => act !== "leave"))("comes through %s in one piece, and is himself again after it", (act) => {
        const face = awake();
        face.do(act);
        const { lasts = 6 } = ACTS[act] as { lasts?: number };
        film(face, lasts, () => expect(look(face).numbers.every(Number.isFinite)).toBe(true));
        // What has no end of its own ends when something else comes.
        face.go("listen");
        face.go("idle");
        face.step(1.4);
        const [left, right] = look(face).pieces;
        expect(right.x - left.x).toBeGreaterThan(90);
        for (const eye of [left, right]) expect([eye.bend, eye.star].map(Math.abs).every((n) => n < 0.01)).toBe(true);
    });

    it("falls into his room when the panel opens, and lands with his eyes open", () => {
        const face = new Face(true, 1);
        face.place(0, 0, 1);
        face.do("enter");
        face.step(0.25);
        expect(middle(face).y).toBeLessThan(-150);
        face.step(1);
        expect(Math.abs(middle(face).y)).toBeLessThan(25);
        expect(open(face)).toBeGreaterThan(65);
    });

    it("is gone once he left, whatever the conversation does, and lands in his place when he is called again", () => {
        const face = awake();
        face.do("leave");
        face.step(0.4);
        expect(middle(face).y).toBeLessThan(-400);
        face.go("made");
        face.step(2);
        expect(middle(face).y).toBeLessThan(-400);
        face.do("enter");
        const lowest = Math.max(...film(face, 0.7, () => middle(face).y));
        expect(lowest).toBeGreaterThan(40);
        expect(lowest).toBeLessThan(80);
        face.go("idle");
        face.step(2);
        expect(Math.abs(middle(face).y)).toBeLessThan(25);
    });

    it("looks the same on a slow screen as on a fast one", () => {
        const [slow, fast] = [awake(), awake()];
        for (const face of [slow, fast]) face.go("think");
        for (let i = 0; i < 30; i++) slow.step(1 / 30);
        for (let i = 0; i < 60; i++) fast.step(1 / 60);
        const [a, b] = [look(slow).numbers, look(fast).numbers];
        a.forEach((n, i) => expect(n).toBeCloseTo(b[i], 1));
    });

    it("melts into one drop while he thinks, and parts again", () => {
        const face = awake();
        face.go("think");
        const apart = film(face, 5, () => {
            const [a, b] = look(face).pieces;
            return Math.hypot(a.x - b.x, a.y - b.y);
        });
        expect(Math.min(...apart)).toBeLessThan(45);
        expect(Math.max(...apart)).toBeGreaterThan(95);
    });

    it.each(LASTING)("shows %s for a moment and is calm again", (mood) => {
        const face = awake();
        face.go(mood);
        const { lasts } = MOODS[mood] as { lasts: number };
        // Past the end, and past the blink with which he opens his eyes again.
        face.step(lasts + 1);
        expect(open(face)).toBeGreaterThan(65);
        expect(Math.abs(look(face).pieces[0].bend)).toBeLessThan(0.002);
    });

    it("is as glad about the second change made as about the first", () => {
        const face = awake();
        const glad = () => Math.abs(look(face).pieces[0].bend) > 0.01;
        for (let i = 0; i < 2; i++) {
            face.go("made");
            face.step(2.5);
            expect(glad()).toBe(true);
            face.step(2.4);
            expect(glad()).toBe(false);
        }
    });

    it("finishes the tick before he goes on to the next thing", () => {
        const face = awake();
        face.go("made");
        face.step(0.3);
        face.go("think");
        const eyes = () => look(face).pieces.slice(0, 2).map((eye) => Math.round(eye.x));
        const [before] = film(face, 0.4, eyes).slice(-1);
        const alone = awake();
        alone.go("made");
        alone.step(0.3);
        expect(before).toEqual(film(alone, 0.4, () => look(alone).pieces.slice(0, 2).map((eye) => Math.round(eye.x))).at(-1));
        face.step(0.6);
        alone.step(0.6);
        expect(look(face).numbers).not.toEqual(look(alone).numbers);
    });

    it("lets a tear fall, never rise", () => {
        const face = awake();
        face.go("sorry");
        let last = -Infinity;
        let falls = 0;
        film(face, 6, () => {
            const tear = look(face).pieces[2];
            if (!tear) last = -Infinity;
            // A new tear starts at the eye while the old one is gone.
            else if (tear.y < last - 40) falls++;
            else expect(tear.y).toBeGreaterThan(last - 3);
            last = tear?.y ?? last;
        });
        expect(falls).toBeLessThanOrEqual(2);
    });

    it.each(["idle", "wait", "wary"] as const)("answers a typed word by looking at the words, also while %s", (mood) => {
        const face = awake();
        face.go(mood);
        face.step(1);
        face.notice();
        face.step(0.5);
        const [eye] = look(face).pieces;
        expect(eye.y).toBeGreaterThan(12);
        expect(eye.reach).toBeLessThan(65);
        expect(Math.abs(eye.lid)).toBeLessThan(0.1);
    });

    it.each(["done", "sorry"] as const)("leaves %s behind when the person types the next question", (mood) => {
        const face = awake();
        face.go(mood);
        face.step(1);
        face.notice();
        face.step(0.5);
        const [eye] = look(face).pieces;
        expect(eye.y).toBeGreaterThan(12);
        // Calm again after the words, not back to how the last answer went.
        face.step(1.2);
        expect(open(face)).toBeGreaterThan(65);
    });

    it("moves his bars with the voice, and lets them rest when it is quiet", () => {
        const tallest = (level: number) => {
            const face = awake();
            face.go("listen");
            face.hear(level);
            face.step(1);
            return Math.max(...film(face, 2, () => Math.max(...look(face).pieces.map((bar) => bar.reach))));
        };
        expect(tallest(0)).toBeLessThan(24);
        expect(tallest(1)).toBeGreaterThan(60);
    });

    it("goes to a new place by moving there, but is in his first one at once", () => {
        const face = new Face(true, 1);
        face.place(220, 200, 1);
        expect(middle(face).y).toBeCloseTo(200, 0);
        face.place(220, 32, 0.27);
        face.step(FRAME);
        expect(middle(face).y).toBeGreaterThan(180);
        face.step(2);
        expect(middle(face).y).toBeCloseTo(32, -0.5);
        expect(open(face)).toBeLessThan(25);
    });

    it("is pushed up at once when a card takes his room, and never hangs into it", () => {
        const face = new Face(true, 1);
        face.place(220, 192, 1, 332);
        face.step(1);
        for (const [middle, size, ground] of [[147, 0.74, 242], [32, 0.27, 76]]) {
            face.place(220, middle, size, ground);
            // The first look is before he moved at all: the card is already there.
            for (let frame = 0; frame < 90; frame++) {
                for (const eye of look(face).pieces.slice(0, 2)) {
                    expect(eye.y + eye.reach).toBeLessThanOrEqual(ground);
                    expect(eye.y - eye.reach).toBeGreaterThanOrEqual(0);
                }
                face.step(FRAME);
            }
        }
    });

    it("has one still picture for each mood, for people who asked for less motion", () => {
        const pictures = EVERY_MOOD.map((mood) => {
            const face = new Face(true, 1);
            face.place(220, 200, 1);
            face.still(mood);
            const picture = look(face).numbers;
            face.still(mood);
            expect(look(face).numbers).toEqual(picture);
            if (mood === "idle") expect(open(face)).toBeGreaterThan(65);
            return picture.map(Math.round).join();
        });
        expect(new Set(pictures).size).toBe(EVERY_MOOD.length);
    });
});

describe("Bimo and a hand", () => {
    it("looks at the pointer, near or far", () => {
        for (const [x, y] of [[-900, 0], [300, 40], [0, 400], [-200, -300]]) {
            const face = awake();
            face.watch(x, y);
            face.step(0.6);
            const at = middle(face);
            if (x) expect(Math.sign(at.x)).toBe(Math.sign(x));
            if (Math.abs(y) > 100) expect(Math.sign(at.y)).toBe(Math.sign(y));
        }
    });

    it("is only touched where he is", () => {
        const face = awake();
        expect(face.press(300, 0)).toBe(false);
        expect(face.isUnder(300, 0)).toBe(false);
        expect(face.press(40, -20)).toBe(true);
        // The same place is not on him any more once he got small.
        const small = new Face(true, 1);
        small.place(0, 0, 0.27);
        expect(small.press(60, 0)).toBe(false);
        expect(small.press(12, 0)).toBe(true);
    });

    it("laughs at a poke, and gets dizzy from four in a row", () => {
        const face = awake();
        const squeezed = () => look(face).pieces.length === 4;
        const poke = () => {
            face.press(40, 0);
            face.step(0.1);
            face.release();
            face.step(0.2);
        };
        poke();
        expect(squeezed()).toBe(true);
        for (let i = 0; i < 3; i++) poke();
        face.step(0.5);
        // Two rings, and three drops round his head.
        expect(look(face).pieces).toHaveLength(5);
        // Pokes far apart are just pokes.
        const calm = awake();
        for (let i = 0; i < 6; i++) {
            calm.press(40, 0);
            calm.release();
            calm.step(2);
        }
        expect(look(calm).pieces).toHaveLength(2);
    });

    it("lets an eye be pulled out, but not off, and takes it back", () => {
        const face = awake();
        face.press(60, 0);
        const reached = [150, 400, 5_000].map((x) => {
            face.drag(x, 0);
            face.step(1);
            return Math.max(...look(face).pieces.map((piece) => piece.x));
        });
        expect(reached[0]).toBeGreaterThan(95);
        expect(reached[1]).toBeGreaterThan(reached[0]);
        expect(reached[2]).toBeLessThan(260);
        face.release();
        face.step(1.5);
        expect(look(face).pieces).toHaveLength(2);
        expect(look(face).pieces[1].x).toBeLessThan(90);
    });

    it("closes his eyes when he is stroked, but not when the pointer only passes over him", () => {
        const shut = (face: Face) => look(face).pieces[0].bend < -0.01;
        const stroked = awake();
        film(stroked, 1.4, (_, second) => stroked.watch(70 * Math.sin(second * 9), -20));
        expect(shut(stroked)).toBe(true);
        const passed = awake();
        film(passed, 0.5, (_, second) => passed.watch(-200 + 800 * second, 0));
        expect(shut(passed)).toBe(false);
    });
});

describe("Bimo on his own", () => {
    it("starts to play when nobody comes, never the same twice in a row, and then falls asleep until something moves", () => {
        const face = awake(4);
        const busy = film(face, 48, () => look(face).pieces.length !== 2 || Math.abs(middle(face).x) > 45);
        expect(busy.some(Boolean)).toBe(true);
        face.step(12);
        const asleep = () => look(face).pieces[0].bend < -0.01;
        expect(asleep()).toBe(true);
        face.watch(10, 10);
        face.step(0.8);
        expect(asleep()).toBe(false);
    });

    it("keeps still beside a long answer", () => {
        const face = new Face(true, 4);
        face.place(0, 0, 0.27);
        expect(film(face, 45, () => look(face).pieces.length).every((n) => n === 2)).toBe(true);
    });

    it("plays every game before he repeats one", () => {
        const played: string[] = [];
        const face = awake(2);
        const begin = face.do.bind(face);
        face.do = (act) => {
            played.push(act);
            begin(act);
        };
        // Something moves now and then, so that he does not fall asleep, but not in the way of a game.
        film(face, 240, (_, second) => {
            if (Math.round(second / FRAME) % (60 * 30) === 0) face.go(second % 60 < 30 ? "listen" : "idle");
        });
        const games = played.filter((act) => PLAY.some((game) => game === act));
        expect(new Set(games.slice(0, PLAY.length)).size).toBe(Math.min(PLAY.length, games.length));
    });
});
