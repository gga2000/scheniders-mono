import { describe, expect, it } from "vitest";
import { Face, MOODS, PIECES, type Mood } from "./face";

const FRAME = 1 / 60;
/** The panel is 440 wide, and he is at most 1.35 big in it (components/helper/bimo-face.tsx). */
const HALF_A_PANEL = 220 / 1.35;
type Piece = { x: number; y: number; reach: number; wide: number };

/** The pieces that show, as the drawing gets them, with the face at 0,0 and size 1. */
function look(face: Face): { pieces: Piece[]; numbers: number[] } {
    const boxes = new Float32Array(PIECES * 4);
    const shapes = new Float32Array(PIECES * 4);
    const melt = face.write(boxes, shapes);
    const pieces = Array.from({ length: PIECES }, (_, i) => {
        const [x, y, halfW, halfH] = boxes.slice(i * 4);
        const [round, , cos, sin] = shapes.slice(i * 4);
        return { x, y, round, reach: Math.hypot(halfW, halfH) + round, wide: Math.abs(halfW * cos) + Math.abs(halfH * sin) + round };
    });
    return { pieces: pieces.filter((piece) => piece.round > 0.2), numbers: [...boxes, ...shapes, melt] };
}
function awake(): Face {
    const face = new Face();
    face.place(0, 0, 1);
    face.step(1);
    return face;
}
/** Half height of his left eye. */
const open = (face: Face) => look(face).pieces[0].reach;

describe("Bimo's face", () => {
    it.each(MOODS)("stays whole and in his room while %s, however long it lasts", (mood) => {
        const face = awake();
        face.go(mood);
        let sparks = 0;
        for (let frame = 0; frame < 30 * 60; frame++) {
            if (mood === "listen" && frame % 23 === 0) face.notice();
            face.step(FRAME);
            const { pieces, numbers } = look(face);
            expect(numbers.every(Number.isFinite)).toBe(true);
            expect(pieces.length).toBeGreaterThanOrEqual(2);
            // His eyes never leave; what flies off him when he found something may.
            for (const eye of pieces.slice(0, 2)) expect(Math.abs(eye.x) + eye.wide).toBeLessThan(HALF_A_PANEL);
            sparks = Math.max(sparks, pieces.length);
        }
        expect(sparks).toBeLessThanOrEqual(PIECES);
    });

    it("wakes up with his eyes shut, then opens them", () => {
        const face = new Face();
        face.place(0, 0, 1);
        face.step(0.2);
        expect(open(face)).toBeLessThan(30);
        face.step(0.8);
        expect(open(face)).toBeGreaterThan(65);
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
        const apart: number[] = [];
        for (let frame = 0; frame < 5 * 60; frame++) {
            face.step(FRAME);
            const [a, b] = look(face).pieces;
            apart.push(Math.hypot(a.x - b.x, a.y - b.y));
        }
        expect(Math.min(...apart)).toBeLessThan(45);
        expect(Math.max(...apart)).toBeGreaterThan(95);
    });

    it.each([["done", 3.4], ["sorry", 7.2]] as [Mood, number][])("shows %s for a moment and is calm again", (mood, seconds) => {
        const face = awake();
        face.go(mood);
        face.step(seconds - 0.4);
        expect(open(face)).not.toBeCloseTo(75, -1);
        // Past the end of the mood, at a moment of the calm loop without a blink.
        face.step(1.4);
        expect(open(face)).toBeGreaterThan(65);
    });

    it("lets a tear fall, never rise", () => {
        const face = awake();
        face.go("sorry");
        let last = -Infinity;
        let falls = 0;
        for (let frame = 0; frame < 6 * 60; frame++) {
            face.step(FRAME);
            const tear = look(face).pieces[2];
            if (!tear) last = -Infinity;
            // A new tear starts at the eye while the old one is gone.
            else if (tear.y < last - 40) falls++;
            else expect(tear.y).toBeGreaterThan(last - 3);
            last = tear?.y ?? last;
        }
        expect(falls).toBeLessThanOrEqual(2);
    });

    it("answers a typed word by looking at the words", () => {
        const face = awake();
        face.notice();
        face.step(0.5);
        const [eye] = look(face).pieces;
        expect(eye.y).toBeGreaterThan(12);
        expect(eye.reach).toBeLessThan(65);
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

    it("goes to a new place by moving there, but is in his first one at once", () => {
        const face = new Face();
        face.place(220, 200, 1);
        const middle = () => {
            const [a, b] = look(face).pieces;
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        };
        expect(middle().y).toBeCloseTo(200, 0);
        face.place(220, 32, 0.27);
        face.step(FRAME);
        expect(middle().y).toBeGreaterThan(180);
        face.step(2);
        expect(middle().y).toBeCloseTo(32, -0.5);
        expect(open(face)).toBeLessThan(25);
    });

    it("is pushed up at once when a card takes his room, and never hangs into it", () => {
        const face = new Face();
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
        const pictures = MOODS.map((mood) => {
            const face = new Face();
            face.place(220, 200, 1);
            face.still(mood);
            const picture = look(face).numbers;
            face.still(mood);
            expect(look(face).numbers).toEqual(picture);
            if (mood === "idle") expect(open(face)).toBeGreaterThan(65);
            return picture.map(Math.round).join();
        });
        expect(new Set(pictures).size).toBe(MOODS.length);
    });
});
