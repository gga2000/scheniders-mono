// Our example tools on the wall: what holds each of them, and the part of its
// square picture it stands in. Behind each is its painted place: the tool's
// outline as a few straight cuts with round corners, the way a painter tapes it
// off, a bit wider than the tool all round. It is a mask beside its photo
// (<tool>-place.svg), so it wears the shop's own colour.

/** Where a tool hangs on a computer's wall: from the left and from the top, and how large, in % of the wall. */
export type Spot = readonly [left: number, top: number, size: number];

export interface HeldTool {
  /** The steel pins it hangs from or rests on, in % of the picture. */
  pins: readonly (readonly [left: number, top: number])[];
  /** Where the tool begins and ends across the picture, in parts of it. */
  from: number;
  to: number;
  /** Five of them were drawn to fill a wall together: each one's own spot
   *  there. Their shapes leave room for one another, so their squares overlap. */
  spot?: Spot;
}

export const TOOLS: Readonly<Record<string, HeldTool>> = {
  drill: { pins: [[16, 32.2], [56, 30.6]], from: 0.07, to: 0.93, spot: [44.5, 0.5, 54] },
  screwdrivers: { pins: [[23.2, 13.2], [37.7, 13.2], [52.5, 13.2], [67.3, 13.2], [82, 13.2]], from: 0.15, to: 0.9, spot: [0, 1.5, 46.5] },
  saw: { pins: [[28.5, 69.9], [87, 69.2]], from: 0.08, to: 0.93, spot: [46.5, 48.8, 52] },
  pliers: { pins: [[52.6, 39.4]], from: 0.36, to: 0.68, spot: [-8.5, 49, 45.5] },
  hammer: { pins: [[43.2, 24.6], [55.6, 24.6]], from: 0.27, to: 0.73, spot: [12, 49.5, 45.5] },
  spanners: { pins: [[7.6, 15.6], [19.6, 16.4], [32.2, 17.4], [45.2, 18.8], [59, 20.2], [73.6, 21.8], [89, 23.4]], from: 0.07, to: 0.91 },
  tape: { pins: [[46, 48], [61, 45.6]], from: 0.27, to: 0.73 },
  toolbox: { pins: [[43, 11.6], [57, 11.6]], from: 0.07, to: 0.95 },
};

/** Where the one hook of a print is, in % of the box it hangs in. */
export const PRINT_HOOK = [50, 8.2] as const;

const FILE = /\/t2_workshop\/([a-z]+)\.webp$/;

/** The example tool in a photo, or null for a photo of the shop's own. */
export function heldTool(src: string | null | undefined): (HeldTool & { place: string }) | null {
  const name = FILE.exec(src ?? "")?.[1];
  const tool = name ? TOOLS[name] : undefined;
  return src && tool ? { ...tool, place: src.replace(/\.webp$/, "-place.svg") } : null;
}
