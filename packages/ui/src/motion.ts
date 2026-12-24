/**
 * The motion system for framer-motion: the same timings (in seconds) and curves
 * as styles/motion.css, which explains when to use each.
 */
export const MOTION = { fast: 0.12, base: 0.2, slow: 0.32, exit: 0.14 } as const;

type Curve = [number, number, number, number];
/** Arrives quickly, lands softly. */
export const EASE_OUT: Curve = [0.22, 1, 0.36, 1];
/** Moves from one place to another, both in view. */
export const EASE_MOVE: Curve = [0.4, 0, 0.2, 1];

/** Large surfaces and list moves that can be interrupted: settles with no visible bounce. */
export const SPRING_MOVE = { type: "spring", stiffness: 380, damping: 36 } as const;

/** What a motion component without its own `transition` uses. */
export const DEFAULT_TRANSITION = { duration: MOTION.base, ease: EASE_OUT };
