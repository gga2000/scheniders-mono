// The brass slider and its leather pull. Held, the pull points at the finger
// and the slider runs after it; let go, the pull swings to rest. Past `enough`
// the zip runs open by itself; before that it stays where it was left, as a
// zip does.

import { quiet } from "../gl";

export interface SliderPlan {
  /** Middle of the zip, css pixels from the left of the stage. */
  middle: number;
  /** The slider's places, down the stage: closed; let go here it runs on; the
   *  inside can be used; out of the picture. */
  top: number;
  enough: number;
  seen: number;
  gone: number;
  /** Where the pull hangs from: below the slider's own place. */
  hangs: number;
  /** One tooth, css pixels: the phone ticks as they pass. */
  tooth: number;
}

/** What the slider opens: told where it is and how wide the sides stand, 0 to 1. */
export interface Sides {
  at(y: number, wide: number): void;
}

export interface Slider {
  grab(x: number, y: number): void;
  drag(x: number, y: number): void;
  drop(): void;
  /** The pull swings a little: this part moves, take hold of it. */
  nudge(): void;
  open(): void;
  shut(): void;
  /** Where it is, for the slider that takes its place. */
  place(): Place;
  free(): void;
}

export interface Place {
  y: number;
  wide: number;
  open: boolean;
  /** The finger that holds it, if one does. */
  hand: Hand | null;
}

interface Hand {
  x: number;
  y: number;
  off: number;
}

type Way = "still" | "held" | "opening" | "shutting";

/** How wide the sides stand over a closed zip. */
const AJAR = 0.55;
/** How far the pull swings, in radians. */
const MOST_TURN = 0.9;

export function zipSlider(
  parts: { carrier: HTMLElement; pull: HTMLElement },
  plan: SliderPlan,
  sides: Sides,
  from: Place | null,
  told: (open: boolean) => void,
): Slider {
  let way: Way = from?.hand ? "held" : "still";
  let open = from?.open ?? false;
  let y = open ? plan.gone : Math.max(plan.top, from?.y ?? plan.top);
  let wide = from?.wide ?? AJAR;
  let speed = 0;
  let turn = 0;
  let spin = 0;
  let frame = 0;
  let last = 0;
  let ticked = 0;
  const hand: Hand = from?.hand ?? { x: 0, y: 0, off: 0 };

  const tell = (now: boolean) => {
    if (open === now) return;
    open = now;
    told(now);
  };
  const show = () => {
    parts.carrier.style.transform = `translate3d(0,${y.toFixed(2)}px,0)`;
    parts.pull.style.transform = `rotate(${turn.toFixed(4)}rad)`;
    sides.at(y, wide);
  };

  const move = (dt: number) => {
    const before = speed;
    if (way === "held") {
      const to = Math.max(plan.top, Math.min(plan.gone, hand.y - hand.off));
      speed += ((to - y) * 520 - speed * 40) * dt;
    } else if (way === "opening") speed += ((plan.gone - y) * 30 + 620 - speed * 7) * dt;
    else if (way === "shutting") speed += ((plan.top - y) * 60 - 260 - speed * 9) * dt;
    else speed *= Math.exp(-dt * 16);
    y += speed * dt;
    if (y > plan.gone) {
      y = plan.gone;
      speed = 0;
      way = "still";
    }
    if (y < plan.top) {
      y = plan.top;
      speed = 0;
      if (way === "shutting") way = "still";
    }
    // The pull: a short pendulum that also feels the slider start and stop.
    if (way === "held") {
      const to = Math.atan2(-(hand.x - plan.middle), Math.max(30, hand.y - (y + plan.hangs)));
      spin += ((Math.max(-MOST_TURN, Math.min(MOST_TURN, to)) - turn) * 420 - spin * 30) * dt;
    } else {
      const jolt = Math.max(-60, Math.min(90, ((speed - before) / Math.max(dt, 0.001)) * 0.012));
      spin += (-(58 + jolt) * Math.sin(turn) - spin * 1.9 + (way === "still" ? 0 : Math.sin(y * 0.09) * speed * 0.012)) * dt;
    }
    turn += spin * dt;
    // It never swings past the leather it hangs on.
    if (Math.abs(turn) > MOST_TURN) {
      turn = Math.sign(turn) * MOST_TURN;
      spin *= -0.3;
    }
    const far = Math.max(0, (y - plan.top) / (plan.seen - plan.top));
    wide += (AJAR + (1 - AJAR) * Math.min(1, far * 1.6) - wide) * Math.min(1, dt * 9);
    if (way !== "shutting" && y >= plan.seen) {
      if (way === "held") way = "opening";
      tell(true);
    }
    if (open && y <= plan.top) tell(false);
  };

  const step = (now: number) => {
    frame = 0;
    const dt = Math.min(0.034, last ? (now - last) / 1000 : 0.016);
    last = now;
    const n = Math.ceil(dt / 0.006);
    for (let i = 0; i < n; i++) move(dt / n);
    const tooth = Math.floor(y / plan.tooth);
    if (tooth !== ticked && way === "held") navigator.vibrate?.(4);
    ticked = tooth;
    show();
    if (way !== "still" || Math.abs(speed) > 0.5 || Math.abs(spin) > 0.004 || Math.abs(turn) > 0.004) wake();
    else last = 0;
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(step);
  };
  /** All at once, for a shopper who asked for less movement. */
  const jump = (now: boolean) => {
    y = now ? plan.gone : plan.top;
    wide = now ? 1 : AJAR;
    show();
    tell(now);
  };
  show();

  return {
    grab: (x, at) => {
      way = "held";
      hand.x = x;
      hand.y = at;
      hand.off = at - y;
      wake();
    },
    drag: (x, at) => {
      hand.x = x;
      hand.y = at;
      wake();
    },
    drop: () => {
      if (way !== "held") return;
      way = y > plan.enough ? "opening" : "still";
      wake();
    },
    nudge: () => {
      if (way !== "still" || open) return;
      spin += 1.7;
      wake();
    },
    open: () => {
      if (quiet()) return jump(true);
      way = "opening";
      spin += 2;
      wake();
    },
    shut: () => {
      if (quiet()) return jump(false);
      way = "shutting";
      wake();
    },
    place: () => ({ y, wide, open, hand: way === "held" ? hand : null }),
    free: () => cancelAnimationFrame(frame),
  };
}
