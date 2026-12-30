// How the pieces of an order lie on this look's cart, form and thank-you page:
// our cut-outs as they are, a photo a shop took itself in a round gold locket.

import { CUT_OUT, GOLD, swept } from "./velvet";

const CUT = `img${CUT_OUT}`;
const OWN = `img:not(${CUT_OUT})`;

/** The share of the frame that is bare on either side of our cut-outs, by the
 *  number of the photo. A locket leaves .09, and its shadow needs the rest. */
const BARE = [0.158, 0.196, 0.067, 0.233, 0.085, 0.05, 0.24, 0.128];

/** The photo that fills the square `of`, and `--bare` for whoever lays the
 *  square over an edge. `--fall` is how far a locket throws its shadow. */
export const laid = (of: string) => `
${of}{--bare:.055}
${BARE.map((share, i) => `${of}:has(img:is([src*="t1_lapis%2Fp${i + 1}"],[src*="t1_lapis/p${i + 1}"])){--bare:${share}}`).join("\n")}
${of} ${CUT}{object-fit:contain}
${of} ${OWN}{inset:0!important;width:82%!important;height:82%!important;margin:auto;padding:2.2%;border-radius:50%;background:${GOLD};object-fit:cover;box-shadow:${swept("calc(var(--fall,.5rem)/12)", 12, 40)}}
`;
