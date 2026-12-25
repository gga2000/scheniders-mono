// The brass slider and its leather pull. Held, the pull points at the finger
// and the slider runs after it; let go, the pull swings to rest. Past half way
// the zip runs open by itself; before that it stays where it was left, as a
// zip does.

import type { Zip } from "./zip";

export interface SliderPlan {
  /** Highest and lowest the slider goes, css pixels from the top of the stage. */
  top: number;
  bottom: number;
  /** Where the pull hangs from: below the slider's own place. */
  hangs: number;
  /** One tooth, css pixels: the phone ticks as they pass. */
  tooth: number;
}

export interface Slider {
  grab(x: number, y: number): void;
  drag(x: number, y: number): void;
  drop(): void;
  open(): void;
  shut(): Promise<void>;
  free(): void;
}

type Way = "still" | "held" | "opening" | "shutting";

export function zipSlider(
  parts: { carrier: HTMLElement; pull: HTMLElement },
  /** Middle of the zip, css pixels from the left of the stage. */
  middle: number,
  zip: Zip,
  plan: SliderPlan,
  opened: () => void,
): Slider {
  let way: Way = "still";
  let y = plan.top;
  let speed = 0;
  let turn = 0;
  let spin = 0;
  let wide = 0.55;
  let frame = 0;
  let last = 0;
  let ticked = 0;
  let told = false;
  let shutDone: (() => void) | null = null;
  const hand = { x: 0, y: 0, off: 0 };

  const show = () => {
    parts.carrier.style.transform = `translate3d(0,${y.toFixed(2)}px,0)`;
    parts.pull.style.transform = `rotate(${turn.toFixed(4)}rad)`;
    zip.at(y, wide);
  };

  const move = (dt: number) => {
    const before = speed;
    if (way === "held") {
      const to = Math.max(plan.top, Math.min(plan.bottom, hand.y - hand.off));
      speed += ((to - y) * 520 - speed * 40) * dt;
    } else if (way === "opening") speed += ((plan.bottom - y) * 46 + 620 - speed * 7.5) * dt;
    else if (way === "shutting") speed += ((plan.top - y) * 60 - 260 - speed * 9) * dt;
    else speed *= Math.exp(-dt * 16);
    y += speed * dt;
    if (y > plan.bottom) {
      y = plan.bottom;
      speed = 0;
      if (way === "opening") way = "still";
    }
    if (y < plan.top) {
      y = plan.top;
      speed = 0;
      if (way === "shutting") {
        way = "still";
        told = false;
        shutDone?.();
        shutDone = null;
      }
    }
    // The pull: a short pendulum that also feels the slider start and stop.
    if (way === "held") {
      const to = Math.atan2(-(hand.x - middle), Math.max(30, hand.y - (y + plan.hangs)));
      spin += ((Math.max(-0.9, Math.min(0.9, to)) - turn) * 420 - spin * 30) * dt;
    } else {
      const jolt = (speed - before) / Math.max(dt, 0.001);
      spin += (-(58 + jolt * 0.012) * Math.sin(turn) - spin * 1.9 + (way === "still" ? 0 : Math.sin(y * 0.09) * speed * 0.012)) * dt;
    }
    turn += spin * dt;
    const far = (y - plan.top) / (plan.bottom - plan.top);
    const to = 0.55 + 0.45 * Math.min(1, Math.max(0, far) * 1.6);
    wide += (to - wide) * Math.min(1, dt * 9);
    if (far > 0.985 && !told) {
      told = true;
      opened();
    }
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
  // It arrives swinging a little: this part moves, take hold of it.
  spin = 1.7;
  show();
  wake();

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
      const far = (y - plan.top) / (plan.bottom - plan.top);
      way = far > 0.45 && !told ? "opening" : far < 0.08 && told ? "shutting" : "still";
      wake();
    },
    open: () => {
      way = "opening";
      spin += 2;
      wake();
    },
    shut: () =>
      new Promise((done) => {
        shutDone = done;
        way = "shutting";
        wake();
      }),
    free: () => cancelAnimationFrame(frame),
  };
}
