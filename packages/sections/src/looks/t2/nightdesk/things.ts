// What stands on the desk of Night desk's opening, and where: left, top, width
// and height in per cent of the tall photo and of the wide one, and the place of
// its small light, in per cent of itself, where the thing is dark whatever the
// light. A shop that sells one of these says its name and price when it is touched.
// Server-safe: no hooks, no "use client".

type Box = readonly [left: number, top: number, width: number, height: number];

interface Place {
  tall: Box;
  wide: Box;
  led: readonly [across: number, down: number];
}

/** The later one lies over the earlier: the headset stands before the screen. */
export const THINGS = {
  screen: { tall: [13.4, 47.2, 56.6, 20], wide: [32.9, 44.9, 34, 26], led: [96, 9] },
  pc: { tall: [66, 51.4, 31.5, 23.4], wide: [67.8, 48.9, 14.8, 32.2], led: [61, 9] },
  headset: { tall: [2.4, 55.6, 22.4, 18.6], wide: [21.6, 53, 10.2, 26], led: [72, 50] },
  keyboard: { tall: [21.5, 71.6, 37, 8.4], wide: [40, 76.6, 16.4, 8], led: [50, 45] },
  mouse: { tall: [59.5, 71.6, 13.5, 8.4], wide: [57.2, 76.6, 6.8, 8], led: [44, 38] },
} as const satisfies Record<string, Place>;

export type ThingKey = keyof typeof THINGS;
export const THING_KEYS = Object.keys(THINGS) as ThingKey[];

/** One of them, as the shop sells it. */
export interface Thing {
  key: ThingKey;
  name: string;
  href: string;
  src: string;
  price: number;
}

const ruleOf = (key: ThingKey, [left, top, width, height]: Box): string => `.nd-spot[data-thing=${key}],[data-touched=${key}]>.nd-room{--nd-l:${left};--nd-t:${top};--nd-w:${width};--nd-h:${height}}`;

/** Where each of them stands, for its own box and for the light that falls on it. */
export const thingsAt = (photo: "tall" | "wide"): string => THING_KEYS.map((key) => ruleOf(key, THINGS[key][photo])).join("\n");
export const LEDS = THING_KEYS.map((key) => `.nd-spot[data-thing=${key}]{--dx:${THINGS[key].led[0]}%;--dy:${THINGS[key].led[1]}%}`).join("\n");
