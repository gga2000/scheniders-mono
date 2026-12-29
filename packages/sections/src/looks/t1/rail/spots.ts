/** Windows wide enough for the rail to end beside the title, computers and
 *  tablets lying down; `NARROW` is every other one. */
export const WIDE = "(min-width:1024px),(min-width:760px) and (min-aspect-ratio:1/1)";
export const NARROW = "(max-width:759.98px),(max-width:1023.98px) and (max-aspect-ratio:999/1000)";

// Where each hanger is on the rail, from how many pieces it stands from the
// one that faces the shopper. Pure: the server draws the standing picture with
// it, and `use-rail` every frame after that. Lengths are in widths of the
// hanger photo (`--w` in the stylesheet).

/** The one beside the front, turned away, and each one behind it. */
const NEAR = { phone: 0.345, wide: 0.42 };
const STEP = { phone: 0.105, wide: 0.125 };
/** Degrees a hanger is turned away from the shopper. */
const TURN = 67;
/** On a computer the rail ends beside the title: what is pushed to that end
 *  stands closer and closer, inside this length. */
const BUNCH = 0.48;
/** How far along the rail a hanger is still drawn. */
const SEEN = 6;
/** A rail that goes round needs this many hangers, so that nobody sees one
 *  leave at one end and come back at the other. */
const ROUND = 12;
/** A hanger's own width: no garment of ours reaches further. */
export const BOX = 0.62;
/** From this many pieces on the rail goes round. */
const LOOPS = 4;

export const loops = (pieces: number) => pieces >= LOOPS;
export const hangers = (pieces: number) => (loops(pieces) ? pieces * Math.ceil(ROUND / pieces) : pieces);

/** The same place on a rail that goes round, the short way. */
export const around = (o: number, count: number) => ((((o + count / 2) % count) + count) % count) - count / 2;

export interface Spot {
  /** From the front, to the right, in a shop read from right to left. */
  x: number;
  turn: number;
  /** How dark it is, away from the sun: 0 to 1. */
  dark: number;
  layer: number;
  seen: boolean;
}

/** `o`: pieces from the front; the next one stands at -1. */
export function spotOf(o: number, wide: boolean): Spot {
  const size = wide ? "wide" : "phone";
  const far = Math.abs(o);
  const side = Math.sign(o);
  const k = Math.min(1, far);
  const turned = k * k * (3 - 2 * k);
  const behind = Math.max(0, far - 1);
  const along = wide && o > 0 ? BUNCH * (1 - Math.exp((-behind * STEP.wide) / BUNCH)) : behind * STEP[size] * (1 - behind * 0.02);
  return {
    x: side * (turned * NEAR[size] + along),
    turn: -side * turned * TURN,
    dark: Math.min(0.66, turned * 0.24 + behind * 0.1),
    layer: 100 - Math.round(far * 10),
    seen: far <= SEEN,
  };
}

/** How far a finger goes for one piece. */
export const reachOf = (wide: boolean) => (wide ? NEAR.wide : NEAR.phone) * 1.15;
