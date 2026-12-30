// What the order pages of the boxes look are built of: a box whose lid says
// the page's title, the label on its front, and the shoes on top of it.

import { box, PAPER } from "./cardboard";

/** The look's example photos are cut out. A shop's own photo is a print. */
export const CUT = 'img:is([src*="t1_boxes%2Fp"],[src*="t1_boxes/p"])';
export const PRINT = `img:not(${CUT.slice(3)})`;

/** Where the label starts: under the lid, with card to be seen around it. */
export const ON_FRONT = "calc(var(--lid) + var(--in)) calc(var(--proud) + var(--in)) var(--in)";

const layer = (inset: string, z: number) => `content:"";position:absolute;z-index:${z};inset:${inset}`;

/** A closed box with its label, drawn under what `of` holds: `of` needs
 *  `ON_FRONT` as its padding. `z`: 0 where `of` may not be a layer of its own. */
export const boxUnder = (of: string, z = -1) => `
${of}::before{${layer("0", z)};${box()}}
${of}::after{${layer(ON_FRONT, z)};${PAPER}}
`;

/** The ruled lines of a label: under a part of it, and over one. */
export const RULED = "inset 0 -2px 0 var(--rule)";
export const OVER = "inset 0 2px 0 var(--rule)";

/** Words of `--letters` letters printed on a lid that is `--deep` high: one
 *  line of `size`, or two where one line of them would be small. */
export const news = (of: string, size: string, room: string) => {
  const line = `(${room}) / (var(--letters,24) * .46 * var(--bk-display-wide,1.15))`;
  return `${of}{display:flex;align-items:center;height:var(--deep);margin:0;padding:0 var(--pad);color:var(--say);font-family:var(--bk-font-display);font-size:max(min(${size},${line}),min(1.375rem,${line} / .56));font-weight:800;line-height:1.2;text-align:start;text-wrap:wrap}`;
};

/** Shoes on a lid, in the sun of the room. */
export const SHOES = "object-fit:contain;object-position:50% 100%;mask-image:none;filter:drop-shadow(.375rem .25rem .375rem rgb(18 20 38/.32))";
/** A shop's own photo there: a square print that leans on the wall. */
export const PRINTED = "inset:auto 0 0!important;width:auto!important;height:calc(100% - var(--rise,0rem) - .5rem)!important;max-width:calc(100% - 1rem);margin-inline:auto;aspect-ratio:1;object-fit:cover;border:.5rem solid var(--bk-surface-alt);border-bottom:0;box-shadow:0 1px 2px rgb(0 0 0/.3),.375rem 0 1.25rem -.25rem rgb(0 0 0/.5)";

/** A title printed on a lid: one line, `size` large where its letters fit into
 *  `room`. */
export const onLid = (h1: string, size: string, room: string) => `
${h1}{width:auto;color:var(--say);line-height:1.2;white-space:nowrap}
${h1} :is(.fit,.fit>span,.fit>span>span){display:inline;width:auto;inline-size:auto;font-size:inherit;container-type:normal}
${h1} .fit::after{content:none}
${h1}>span{font-size:min(${size},(${room}) / (var(--stack) * var(--longest) * .52 * var(--bk-display-wide,1.15)))}
`;
