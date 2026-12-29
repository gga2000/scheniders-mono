// The wall two of the looks stand before, the abaya rail and the goal: one
// sheet of plaster in hard sun from the upper left. Its file is a map of light,
// not colour, laid over the shop's own surface, so any palette paints it.

export const TILE = "url(/looks/t1/rail-wall.webp)";

/** A shadow on that wall is its own colour, much deeper. */
export const SHADE = "--shade:color-mix(in srgb,var(--bk-surface) 20%,#000)";
export const shade = (alpha: number) => `color-mix(in srgb,var(--shade) ${alpha}%,transparent)`;

/** One flat colour, as a layer of a background. */
export const flat = (colour: string) => `linear-gradient(${colour},${colour})`;
