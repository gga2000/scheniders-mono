// The hands of the watch, drawn over its photo in the photo's own pixels.
// Server-safe.

/** Radius of the photographed dial. */
export const DIAL = 566;

export interface Hand {
  tip: string;
  left: string;
  right: string;
  tail: string;
}

function hand(length: number, width: number, tail: number, widest: number): Hand {
  return {
    tip: `0,${-length}`,
    left: `${-width / 2},${-length * widest}`,
    right: `${width / 2},${-length * widest}`,
    tail: `0,${length * tail}`,
  };
}

export const HOUR = hand(DIAL * 0.52, DIAL * 0.115, 0.24, 0.2);
export const MINUTE = hand(DIAL * 0.83, DIAL * 0.092, 0.2, 0.16);
export const HOUR_GLOW = hand(DIAL * 0.447, DIAL * 0.046, -0.232, 0.28);
export const MINUTE_GLOW = hand(DIAL * 0.714, DIAL * 0.037, -0.232, 0.28);

export function half({ tip, tail, ...sides }: Hand, side: "left" | "right"): string {
  return `${tip} ${sides[side]} ${tail}`;
}

export function whole({ tip, left, tail, right }: Hand): string {
  return `${tip} ${left} ${tail} ${right}`;
}

/** The light comes from the upper left, so each face of a hand gets lighter
    or darker as the hand turns. */
export function face(angle: number, side: -1 | 1): string {
  const towardsLight = side * Math.cos(angle) * -0.6 + side * Math.sin(angle) * -0.8;
  const grey = Math.round(58 + Math.min(1, Math.max(0, 0.5 + 0.55 * towardsLight)) * 192);
  return `rgb(${grey - 2} ${grey + 2} ${grey})`;
}

/** Hands that stand still, for a watch shown small. */
export function StillHands({ minutes, className }: { minutes: number; className?: string }) {
  const hands = [
    { shape: HOUR, glow: HOUR_GLOW, turn: (minutes / 720) * Math.PI * 2 },
    { shape: MINUTE, glow: MINUTE_GLOW, turn: ((minutes % 60) / 60) * Math.PI * 2 },
  ];
  return (
    <svg className={className} viewBox={`${-DIAL} ${-DIAL} ${DIAL * 2} ${DIAL * 2}`} aria-hidden="true">
      {hands.map(({ shape, glow, turn }) => (
        <g key={shape.tip}>
          <polygon transform={`translate(12 16) rotate(${(turn * 180) / Math.PI})`} points={whole(shape)} fill="rgb(0 20 12 / .45)" />
          <g transform={`rotate(${(turn * 180) / Math.PI})`}>
            <polygon points={half(shape, "left")} fill={face(turn, -1)} />
            <polygon points={half(shape, "right")} fill={face(turn, 1)} />
            <polygon points={whole(glow)} fill="#eef3e6" />
          </g>
        </g>
      ))}
      <circle r={DIAL * 0.045} fill="#d9ddd8" stroke="#6b7570" strokeWidth="5" />
    </svg>
  );
}
