import type { Body, Piece } from "./liquid";

/** What a move sees and can do. Everything it does not mention rests: spare pieces inside the eyes, the body in its place. */
export interface Stage {
    /** Seconds alive. */
    readonly clock: number;
    /** 0 to 1, drawn anew each time a move starts, so that it never plays the same way twice. */
    readonly luck: number;
    /** Which side a line of words starts on: 1 the right (Arabic), -1 the left. */
    readonly start: 1 | -1;
    /** How loud the voice he hears is, 0 to 1. */
    readonly loud: number;
    /** The finger or pointer that holds him, from his middle. */
    readonly finger: { x: number; y: number; fromX: number; fromY: number };

    /** Where a piece belongs now; `pull` is how quickly it goes there, `calm` how little it swings. */
    put(piece: number, goal: Piece, pull?: number, calm?: number): void;
    /** The piece is simply there. For what nobody sees at that moment. */
    jump(piece: number, goal: Piece): void;
    /**
     * Both eyes, on a head that turns: `x` and `y` count from where each eye
     * sits. `side` is -1 for the left one. Open eyes blink by themselves.
     */
    eyes(shape: Piece | ((side: -1 | 1) => Piece), pull?: number, calm?: number): void;
    /** Where his head points, in radians from you: right and down are above 0. Without it he looks where he likes. */
    look(yaw: number, pitch: number): void;
    /** How far apart pieces still melt into each other. */
    melt(reach: number): void;
    body(goal: Body, pull?: number, calm?: number): void;
    /** Pushes the whole of him, in units a second; `press` flattens him. */
    kick(x: number, y: number, press: number): void;
    /** True once, in the tick in which the move passes this second. */
    passes(second: number): boolean;
    /** Where a piece is at this moment. */
    x(piece: number): number;
    y(piece: number): number;
    /** The eyes trade places: after they jumped over each other. */
    swapEyes(): void;
}

/** One thing he does: `play` says where everything belongs, `t` seconds in. */
export type Move = {
    /** Seconds it takes. Without it, it goes on until something else comes. */
    lasts?: number;
    /** So long nothing but a finger cuts it short: less would be a flicker. */
    hold?: number;
    /** The second that says the most in one picture, for people who asked their device for less motion. */
    still?: number;
    play: (on: Stage, t: number) => void;
};

/** An eye that is simply open. */
export const OPEN = { h: 48, r: 27 } as const satisfies Piece;
/** Happy: a hill. Content or asleep: a bowl. */
export const GLAD = { y: 24, w: 42, r: 13, bend: 0.0275 } as const satisfies Piece;
export const SHUT = { y: 18, w: 34, r: 11, bend: -0.026 } as const satisfies Piece;

export const clamp = (n: number, from = 0, to = 1) => Math.min(to, Math.max(from, n));
/** 0 to 1, starting and landing softly. */
export const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
/** 0 to 1 to 0, like a hop. */
export const arch = (n: number) => (n <= 0 || n >= 1 ? 0 : 4 * n * (1 - n));
