/** Faces that go with what his body does (Face.wear in ../face.ts): each stays until he does something else. */
import { squeezed } from "../acts";
import { GLAD, SHUT, type Move } from "../stage";

const { sin, PI } = Math;

const eyes = (shape: Parameters<Parameters<Move["play"]>[0]["eyes"]>[0], pull = 22, calm = 0.5): Move => ({ play: (on) => on.eyes(shape, pull, calm) });

export const GLADLY = eyes((side) => ({ ...GLAD, x: side * 4 }));
export const CALMLY = eyes(SHUT, 18, 0.7);
export const AMAZED = eyes({ h: 55, r: 31 }, 32, 0.42);
/** Round and a little lower: something good is about to come. */
export const HOPEFULLY = eyes({ y: 12, h: 32, r: 28 }, 22, 0.6);
/** Lids half down. */
export const BORED = eyes({ h: 48, r: 27, lid: 0.46 }, 14, 0.7);
/** Lids that get heavier, from 0 to 1. */
export const drowsy = (heavy: number): Move => eyes({ y: 10 * heavy, h: 48 - 26 * heavy, r: 27 - 4 * heavy, lid: 0.55 * heavy }, 14, 0.8);
/** Lids that fall to the middle: he means it. */
export const FIRMLY = eyes((side) => ({ h: 46, r: 27, lid: 0.3, tilt: 0.3 * side }), 24, 0.5);
export const SADLY = eyes((side) => ({ x: side * -3, y: 10, h: 30, r: 24, turn: side * -0.3 }), 14, 0.6);
/** It tickles, and any moment now it comes. */
export const TICKLED = eyes((side) => ({ y: -8, h: 10, r: 17, tilt: 0, turn: side * 0.24 }), 14, 0.6);
/** With all his strength: > <, shaking. */
export const STRAINED: Move = { play: (on) => squeezed(on, 3 * sin(on.clock * 60), 0) };
/** His two eyes make one tick: short stroke, long stroke. */
export const TICKED: Move = {
    play(on) {
        on.put(0, { x: -33, y: 21, w: 22, r: 15, turn: PI / 4 }, 30, 0.55);
        on.put(1, { x: 19, y: -4, w: 54, r: 15, turn: -0.85 }, 26, 0.5);
        on.melt(14);
    },
};
/** Through a glass, one eye is much bigger. `side`: which one. */
export const magnified = (side: -1 | 1): Move => eyes((at) => (at === side ? { x: at * 12, h: 62, r: 40 } : { x: at * 6, h: 30, r: 23, lid: 0.2 }), 20, 0.5);
/** Stars in his eyes. */
export const STARRY: Move = {
    play(on) {
        on.eyes((side) => ({ x: side * 6, h: 50 + 5 * sin(on.clock * 7), r: 9, star: 1, turn: side * 0.2 * sin(on.clock * 3) }), 20, 0.4);
        on.melt(10);
    },
};
