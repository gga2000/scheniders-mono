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

/** The room behind a whole page, whose part comes up behind the header: the wall
 *  begins at the top of the screen, and ends in the page's own colour. Where
 *  the header cannot be clear (`--sky`), the wall fades in under it. */
export const ROOM_NARROW = `background:linear-gradient(var(--sky,var(--bk-surface)) 3.5rem,transparent 10.5rem,transparent 86vw,var(--bk-surface) 134vw),url(${LIGHT}/boxes-room-m.webp) 50% 0/100% auto no-repeat,var(--bk-surface);background-blend-mode:normal,hard-light`;
/** The same on a computer, where a page is `--h` tall under the header. */
export const ROOM_WIDE = `background:linear-gradient(var(--sky,var(--bk-surface)) 4.5rem,transparent 12.5rem,transparent calc(var(--h) * .8 + 4.5rem),var(--bk-surface) calc(var(--h) + 4.5rem)),url(${LIGHT}/boxes-room-d.webp) 50% 0/100% calc(var(--h) + 4.5rem) no-repeat,var(--bk-surface);background-blend-mode:normal,hard-light`;

/** Printed card: the light on a lid or a front, over the box's own colour. */
export const card = (part: "lid" | "front", face = "var(--face)") => `background:${face} url(${LIGHT}/box-${part}.webp) 0 0/100% 100%;background-blend-mode:hard-light`;

/** The same card with no end to it, for a side too large for the photo. */
export const board = (face = "var(--face)") =>
  `background:linear-gradient(transparent var(--lid),rgb(0 0 0/.42) 0,transparent calc(var(--lid) + 1.75rem)),url(${LIGHT}/box-board.webp) 0 0/25rem,${face};background-blend-mode:normal,hard-light`;

/** A whole closed box in one empty element: the lid, `--lid` high and as wide
 *  as the element, and under it the front, a little narrower. */
export const box = (face = "var(--face)") =>
  `padding:calc(var(--lid) - 1px) var(--proud,.3125rem) 0;background:url(${LIGHT}/box-lid.webp) 0 0/100% var(--lid) no-repeat border-box,linear-gradient(${face} 0 0) 0 0/100% var(--lid) no-repeat border-box,linear-gradient(rgb(0 0 0/.42),transparent) 0 0/100% 1.5rem no-repeat content-box,url(${LIGHT}/box-board.webp) 0 0/25rem content-box,linear-gradient(${face} 0 0) content-box;background-blend-mode:hard-light,normal,normal,hard-light,normal;border-radius:3px`;

/** What one sees of an open box over its front: the edges of the card in the
 *  box's own colour, and the paper that stands in it. It ends on the front's
 *  top edge and is `OPEN_TALL` as tall as it is wide. The box is seen from the
 *  height of what stands in it, so its sides run back only a little. */
export const OPEN_TALL = 0.33;
const EDGE = "transparent calc(50% - .5px),var(--face) calc(50% + .5px)";
export const OPEN = `url(${LIGHT}/box-open.webp) 0 0/100% 100% no-repeat,linear-gradient(to bottom right,${EDGE}) 0 100%/8.32% 33.6% no-repeat,linear-gradient(to bottom left,${EDGE}) 100% 100%/8.75% 33.6% no-repeat,linear-gradient(var(--face) 0 0) 48.7% 100%/82.95% 33.6% no-repeat`;

/** The paper in front of what stands in the box, along its edge. `--w` is how
 *  wide the box is. */
export const NEST = `url(${LIGHT}/box-nest.webp) 0 calc(100% + var(--w) * .0108)/100% auto no-repeat`;

/** The board the boxes stand on, along the end of what holds it. */
export const PLANK = `content:"";position:absolute;inset:auto 0 0;height:var(--plank);background:linear-gradient(#fff,var(--bk-surface-alt) 24%,color-mix(in srgb,var(--bk-surface-alt) 80%,var(--bk-ink)));box-shadow:0 .75rem 1rem -.5rem color-mix(in srgb,var(--bk-ink) 42%,transparent)`;

/** The label: white paper behind a thin frame. */
export const PAPER = `background:var(--bk-surface-alt);color:var(--bk-ink);box-shadow:0 0 0 3px var(--frame),0 0 0 4px var(--frame-edge),0 3px 6px rgb(0 0 0/.35)`;
export const FRAME = `--frame:color-mix(in srgb,var(--bk-surface-alt) 84%,var(--bk-ink));--frame-edge:color-mix(in srgb,var(--bk-surface-alt) 45%,var(--bk-ink))`;
