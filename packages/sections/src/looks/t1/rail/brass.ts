// What the abaya shop is made of: one plaster wall in hard sun from the upper
// left, and brass. The wall's file under /looks/t1 is a map of light, not
// colour, laid over the shop's own surface, so any palette paints it. Brass is
// brass in every palette, like the hangers in the photos.

/** The wall. The look's own shop lays one under the whole page and tells its
 *  parts to be see-through (`--t1r-tile`, `--t1r-ground`); a part placed in
 *  another shop brings its own. */
export const WALL =
  "background:var(--t1r-tile,url(/looks/t1/rail-wall.webp)) 0 0/56rem var(--t1r-ground,var(--bk-surface));background-blend-mode:hard-light";

/** A shadow on that wall is its own colour, much deeper. */
export const SHADE = "--shade:color-mix(in srgb,var(--bk-surface) 20%,#000)";
export const shade = (alpha: number) => `color-mix(in srgb,var(--shade) ${alpha}%,transparent)`;

/** Round, polished brass: the sky along its upper edge, the sun in one hard
 *  line, the dark of the room, and the floor's light from below. */
export const brass = (to = "to bottom") =>
  `linear-gradient(${to},#d9c08f 0,#dcbc7c 8%,#75684a 16%,#b3ab7e 22%,#fffdf0 28%,#b5a877 34%,#7d6a42 40%,#54451f 47%,#3a2f12 54%,#46350f 59%,#9f7838 65%,#a67b3d 72%,#9b7234 79%,#b58d4d 87%,#d0ae70 93%,#6b5733)`;

/** Everything is measured in widths of the hanger photo (`--w`): how far a
 *  shadow falls, and how thick the rail is. */
export const CAST = "--sx:calc(var(--w)*.075);--sy:calc(var(--w)*.085);--rh:calc(var(--w)*.045)";
export const cast = (soft: string, alpha = 42) => `drop-shadow(var(--sx) var(--sy) ${soft} ${shade(alpha)})`;

/** The rail itself, with its shadow on the wall. `data-end` on it: the side
 *  where it ends in a brass ball. */
export const ROD = `
.t1r-rod{position:absolute;height:var(--rh);background:${brass()}}
.t1r-rod::before{content:"";position:absolute;z-index:-1;inset:0;transform:translate(var(--sx),var(--sy));background:${shade(40)};filter:blur(1px)}
.t1r-rod>i{position:absolute;top:calc(var(--rh)*-.35);inset-inline-start:calc(var(--rh)*-1.5);width:calc(var(--rh)*1.71);height:calc(var(--rh)*1.7);background:url(/looks/t1/rail-end.webp) 0 0/100% 100%;filter:${cast("1px")}}
`;
