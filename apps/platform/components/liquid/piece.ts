import { rgbOf, type Rgb } from "./colour";
import { Spring } from "./spring";

/** Middle, half width, half height and corner radius, in CSS pixels. */
export interface Shape {
    x: number;
    y: number;
    w: number;
    h: number;
    r: number;
}
const FIELDS = ["x", "y", "w", "h", "r"] as const satisfies readonly (keyof Shape)[];

/** Gets every rounded box that is painted: a shape, its turn as cos and sin, its colour. */
export type Put = (x: number, y: number, w: number, h: number, r: number, cos: number, sin: number, colour: Rgb) => void;

/** One rounded box of liquid. Each side of it is on a spring, so any shape flows into any other. */
export class Piece {
    readonly x = new Spring();
    readonly y = new Spring();
    readonly w = new Spring();
    readonly h = new Spring();
    readonly r = new Spring();
    colour: Rgb;
    private colourGoal: Rgb;
    /** Radians, clockwise. */
    turn = 0;

    constructor(shape: Partial<Shape>, colour: string) {
        this.colour = this.colourGoal = rgbOf(colour);
        this.set(shape);
    }

    set(shape: Partial<Shape>): this {
        for (const field of FIELDS) {
            const value = shape[field];
            if (value !== undefined) this[field].set(value);
        }
        return this;
    }

    go(shape: Partial<Shape>, pull?: number, calm?: number): this {
        for (const field of FIELDS) {
            const value = shape[field];
            if (value !== undefined) this[field].go(value, pull, calm);
        }
        return this;
    }

    paint(colour: string): this {
        this.colour = this.colourGoal = rgbOf(colour);
        return this;
    }

    /** Changes its colour over a moment. */
    turnTo(colour: string): this {
        this.colourGoal = rgbOf(colour);
        return this;
    }

    step(seconds: number): void {
        for (const field of FIELDS) this[field].step(seconds);
        const part = Math.min(1, seconds * 10);
        const [r, g, b] = this.colour;
        const [toR, toG, toB] = this.colourGoal;
        this.colour = [r + (toR - r) * part, g + (toG - g) * part, b + (toB - b) * part];
    }

    write(put: Put): void {
        const w = Math.max(0, this.w.at);
        const h = Math.max(0, this.h.at);
        if (w < 0.3 || h < 0.3) return;
        put(this.x.at, this.y.at, w, h, Math.min(Math.max(0, this.r.at), w, h), Math.cos(this.turn), Math.sin(this.turn), this.colour);
    }
}
