// What the boxes and their room are made of. The files under /looks/t1 are
// maps of light, not colour (hard-light over the brand's own), so a merchant's
// palette paints them.

const LIGHT = "/looks/t1";

/** The room the boxes stand in: light from one side, a floor near the end. */
export const room = (file: "m" | "d", at: string) =>
  `background:var(--bk-surface) url(${LIGHT}/boxes-room-${file}.webp) ${at}/cover;background-blend-mode:hard-light`;

/** The room, fading into the page's own colour where the photo of it ends. */
export const wall = (file: "m" | "d", at: string) =>
  `background:linear-gradient(transparent 82%,var(--bk-surface)),url(${LIGHT}/boxes-room-${file}.webp) ${at}/cover,var(--bk-surface);background-blend-mode:normal,hard-light`;

/** The room behind a whole page: its light comes in under the header, and it
 *  ends in the page's own colour. */
export const ROOM_NARROW = `background:linear-gradient(var(--bk-surface),transparent 7rem,transparent 72vw,var(--bk-surface) 120vw),url(${LIGHT}/boxes-room-m.webp) 50% 0/100% auto no-repeat,var(--bk-surface);background-blend-mode:normal,hard-light`;
/** The same on a computer, where a page is `--h` tall. */
export const ROOM_WIDE = `background:linear-gradient(var(--bk-surface),transparent 8rem,transparent calc(var(--h) * .8),var(--bk-surface) var(--h)),url(${LIGHT}/boxes-room-d.webp) 50% 0/100% var(--h) no-repeat,var(--bk-surface);background-blend-mode:normal,hard-light`;

/** Printed card: the light on a lid or a front, over the box's own colour. */
export const card = (part: "lid" | "front", face = "var(--face)") => `background:${face} url(${LIGHT}/box-${part}.webp) 0 0/100% 100%;background-blend-mode:hard-light`;

/** The same card with no end to it, for a side too large for the photo. */
export const board = (face = "var(--face)") =>
  `background:linear-gradient(transparent var(--lid),rgb(0 0 0/.42) 0,transparent calc(var(--lid) + 1.75rem)),url(${LIGHT}/box-board.webp) 0 0/20rem,${face};background-blend-mode:normal,hard-light`;

/** A whole closed box in one empty element: the lid, `--lid` high and as wide
 *  as the element, and under it the front, a little narrower. */
export const box = (face = "var(--face)") =>
  `padding:var(--lid) var(--proud,.3125rem) 0;background:url(${LIGHT}/box-lid.webp) 0 0/100% var(--lid) no-repeat border-box,linear-gradient(${face} 0 0) 0 0/100% var(--lid) no-repeat border-box,linear-gradient(rgb(0 0 0/.42),transparent) 0 0/100% 1.5rem no-repeat content-box,url(${LIGHT}/box-board.webp) 0 0/20rem content-box,linear-gradient(${face} 0 0) content-box;background-blend-mode:hard-light,normal,normal,hard-light,normal;border-radius:3px`;

/** The label: white paper behind a thin frame. */
export const PAPER = `background:var(--bk-surface-alt);color:var(--bk-ink);box-shadow:0 0 0 3px var(--frame),0 0 0 4px var(--frame-edge),0 3px 6px rgb(0 0 0/.35)`;
export const FRAME = `--frame:color-mix(in srgb,var(--bk-surface-alt) 84%,var(--bk-ink));--frame-edge:color-mix(in srgb,var(--bk-surface-alt) 45%,var(--bk-ink))`;
