// The covered phone as a solid thing: a screen side, a back side and the
// cover's rim between them, cut into flat strips so that CSS can turn it.
// Everything is in per cent of the phone's width.

/** Height, rim depth and corner, for a phone 100 wide. */
export const TALL = 211;
export const DEEP = 12.5;
const CORNER = 18.8;
/** Strips to a corner: enough that the light runs round it without steps. */
const STEPS = 7;

export interface Strip {
  /** Middle of the strip, from the phone's centre. */
  x: number;
  y: number;
  wide: number;
  /** Which way it looks, in degrees: 0 up, 90 right. */
  turn: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** The rim, clockwise from the top edge. */
export const RIM: Strip[] = [0, 90, 180, 270].flatMap((side) => {
  const upright = side % 180 === 0;
  const [half, reach] = upright ? [50, TALL / 2] : [TALL / 2, 50];
  const straight: Strip = {
    x: Math.sin(rad(side)) * (upright ? 0 : reach),
    y: -Math.cos(rad(side)) * (upright ? reach : 0),
    wide: 2 * (half - CORNER),
    turn: side,
  };
  // The corner that follows this side.
  const cx = (side === 0 || side === 90 ? 1 : -1) * (50 - CORNER);
  const cy = (side === 90 || side === 180 ? 1 : -1) * (TALL / 2 - CORNER);
  const step = 90 / STEPS;
  const bend = Array.from({ length: STEPS }, (_, i): Strip => {
    const turn = side + step * (i + 0.5);
    const flat = CORNER * Math.cos(rad(step / 2));
    return { x: cx + Math.sin(rad(turn)) * flat, y: cy - Math.cos(rad(turn)) * flat, wide: 2 * CORNER * Math.tan(rad(step / 2)) * 1.16, turn };
  });
  return [straight, ...bend];
});

/** Where the light comes from: up on the left, in front. */
const LIGHT = [-0.46, -0.62, 0.64] as const;

/** How bright a strip of the rim is while the phone stands turned by `phi`
 *  degrees: 0 in the dark, 1 in full light; null while it looks away. */
export function glow(turn: number, phi: number): number | null {
  const [t, p] = [rad(turn), rad(phi)];
  const [x, y, z] = [Math.sin(t) * Math.cos(p), -Math.cos(t), -Math.sin(t) * Math.sin(p)];
  // A little past edge-on: near the edge of the window the shopper still sees it.
  if (z < -0.25) return null;
  return Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);
}
