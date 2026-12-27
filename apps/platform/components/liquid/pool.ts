import type { Rgb } from "./colour";
import { Drop } from "./drop";
import { Piece, type Shape } from "./piece";
import { Spring } from "./spring";

/** Colour that runs over a rounded box: it spreads from a point, or drains off to the left. */
export interface Cover {
    how: "spread" | "drain";
    /** Read in every frame: the box may move with the page. */
    box: () => Shape;
    colour: Rgb;
    /** Where it spreads from and how far it is, or how far right it still reaches. */
    x: number;
    y: number;
    reach: number;
    /** How high its waves are. */
    wave: number;
}
/** A real part of the page the liquid melts into. Nothing is painted on it, so the part itself seems to flow. */
interface Joined {
    colour: Rgb;
    r?: number;
}
/** One stroke of a picture inside the liquid. `bend`: 1 / radius, above 0 a hill. */
export interface Stroke extends Shape {
    turn: number;
    bend: number;
}
export interface Picture {
    strokes: () => readonly Stroke[];
    colour: Rgb;
    /** Also seen where the liquid runs into a part of the page. */
    overPage?: boolean;
}

/** Slow start, slow end. */
export const inOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
export const easeOut = (t: number): number => 1 - (1 - t) ** 2.4;
export const linear = (t: number): number => t;

/** The liquid of one move: its pieces, and its own clock, so that a quick move is the same move told faster. */
export class Pool {
    rate = 1;
    time = 0;
    readonly pieces = new Set<Piece>();
    readonly joined = new Map<Element, Joined>();
    /** How far apart two pieces still melt into one. */
    readonly melt = new Spring(18, 14, 1);
    cover: Cover | null = null;
    picture: Picture | null = null;
    private waits: { at: number; done: () => void }[] = [];
    private readonly every = new Set<(seconds: number) => void>();

    piece(shape: Partial<Shape>, colour: string): Piece {
        const piece = new Piece(shape, colour);
        this.pieces.add(piece);
        return piece;
    }

    drop(shape: Partial<Shape>, colour: string): Drop {
        const drop = new Drop(shape, colour);
        this.pieces.add(drop);
        return drop;
    }

    wait(seconds: number): Promise<void> {
        return new Promise((done) => this.waits.push({ at: this.time + seconds, done }));
    }

    /** Runs before every frame until the returned call. */
    each(run: (seconds: number) => void): () => void {
        this.every.add(run);
        return () => void this.every.delete(run);
    }

    /** `draw` gets 0 to 1 over `seconds`. */
    tween(seconds: number, draw: (t: number) => void, ease: (t: number) => number = linear): Promise<void> {
        const from = this.time;
        return new Promise((done) => {
            const stop = this.each(() => {
                const t = Math.min(1, (this.time - from) / seconds);
                draw(ease(t));
                if (t < 1) return;
                stop();
                done();
            });
        });
    }

    step(seconds: number): void {
        const own = seconds * this.rate;
        this.time += own;
        const due = this.waits.filter((wait) => wait.at <= this.time);
        this.waits = this.waits.filter((wait) => wait.at > this.time);
        due.forEach((wait) => wait.done());
        for (const run of [...this.every]) run(own);
        for (const piece of this.pieces) piece.step(own);
        this.melt.step(own);
    }
}
