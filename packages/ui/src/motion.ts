/**
 * The motion system for framer-motion: the same timings (in seconds) and curves
 * as styles/motion.css, which explains when to use each.
 */
export const MOTION = { fast: 0.12, base: 0.2, slow: 0.32, exit: 0.14, roll: 0.9, spread: 0.56 } as const;

type Curve = [number, number, number, number];
/** Arrives quickly, lands softly. */
export const EASE_OUT: Curve = [0.22, 1, 0.36, 1];
/** Moves from one place to another, both in view. */
export const EASE_MOVE: Curve = [0.4, 0, 0.2, 1];

/** Large surfaces and list moves that can be interrupted: settles with no visible bounce. */
export const SPRING_MOVE = { type: "spring", stiffness: 380, damping: 36 } as const;

/** What a motion component without its own `transition` uses. */
export const DEFAULT_TRANSITION = { duration: MOTION.base, ease: EASE_OUT };

/**
 * A real spring as a CSS easing, for the Web Animations API and inline
 * transitions: leaves fast, arrives slowly, and passes its mark by about one
 * percent before it rests. Browsers without `linear()` get the plain curve.
 */
export function springEasing(): string {
  springCurve ??=
    typeof CSS !== "undefined" && CSS.supports?.("transition-timing-function", "linear(0, 1)") ? sampleSpring() : `cubic-bezier(${EASE_OUT.join(", ")})`;
  return springCurve;
}
let springCurve: string | undefined;

/** Damping 0.82 of critical, at rest (within 0.1%) at the end of the curve. */
function sampleSpring(): string {
  const damping = 0.82;
  const speed = 8.6;
  const swing = speed * Math.sqrt(1 - damping ** 2);
  const at = (t: number) => 1 - Math.exp(-damping * speed * t) * (Math.cos(swing * t) + ((damping * speed) / swing) * Math.sin(swing * t));
  const points = Array.from({ length: 41 }, (_, i) => (i === 40 ? 1 : Number(at(i / 40).toFixed(4))));
  return `linear(${points.join(", ")})`;
}
