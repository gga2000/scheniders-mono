// The wooden comb. It comes down the middle by itself and the hair parts
// behind it; then it waits in the hair at the side until a hand takes it.

import { quiet } from "../gl";
import type { Hair } from "./hair";

export interface Comb {
  take(x: number, y: number): void;
  move(x: number, y: number): void;
  drop(): void;
  free(): void;
}

/** One pass down the middle, in seconds. */
const PASS = 1.7;

/**
 * @param at where it waits, in parts of the stage: the middle of its teeth
 * @param told how far the hair is: the comb is in it, or it has parted
 */
export function combOver(el: HTMLElement, hair: Hair, { w, h }: { w: number; h: number }, at: { x: number; y: number; turn: number }, told: (state: "combing" | "parted") => void): Comb {
  const wide = el.offsetWidth;
  const tall = el.offsetHeight;
  const home = { x: at.x * w, y: at.y * h };
  const now = { x: w / 2, y: -tall, turn: 0 };
  let goal = { ...home };
  let state: "parting" | "going" | "held" | "still" = "parting";
  let pass = 0;
  let last: "combing" | "parted" | null = null;
  let frame = 0;
  let before = 0;

  const show = () => {
    el.style.transform = `translate3d(${(now.x - wide / 2).toFixed(1)}px,${(now.y - tall * 0.68).toFixed(1)}px,0) rotate(${now.turn.toFixed(2)}deg)`;
  };
  const tell = (next: "combing" | "parted") => {
    if (last === next || last === "parted") return;
    last = next;
    told(next);
  };
  const step = (time: number) => {
    const dt = Math.min(0.034, (time - before) / 1000 || 0.016);
    before = time;
    if (state === "parting") {
      pass = Math.min(1, pass + dt / PASS);
      const p = pass * pass * (3 - 2 * pass);
      now.y = (-0.16 + 1.02 * p) * h;
      now.x = w / 2;
      hair.part(now.y / h + 0.16);
      hair.comb(now.x, now.y);
      if (pass > 0.16) tell("combing");
      if (pass > 0.6) tell("parted");
      if (pass === 1) {
        state = "going";
        hair.part(1.3);
      }
    } else {
      const quick = 1 - Math.exp(-dt * (state === "held" ? 22 : 4.2));
      const dx = (goal.x - now.x) * quick;
      now.x += dx;
      now.y += (goal.y - now.y) * quick;
      const lean = state === "held" ? Math.max(-22, Math.min(22, (dx / dt) * 0.02)) : at.turn;
      now.turn += (lean - now.turn) * (1 - Math.exp(-dt * 6));
      if (state === "held") hair.comb(now.x, now.y);
      else if (Math.hypot(goal.x - now.x, goal.y - now.y) < 0.6) state = "still";
      else if (Math.abs(goal.x - now.x) > w * 0.12) hair.comb(now.x, now.y);
      else hair.letGo();
    }
    show();
    if (state !== "still") frame = requestAnimationFrame(step);
  };
  const go = () => {
    cancelAnimationFrame(frame);
    before = 0;
    frame = requestAnimationFrame(step);
  };

  if (quiet()) {
    Object.assign(now, home, { turn: at.turn });
    state = "still";
    hair.part(1.3);
    show();
    tell("parted");
  } else go();
  el.style.visibility = "visible";

  return {
    take(x, y) {
      goal = { x, y };
      hair.part(1.3);
      tell("parted");
      state = "held";
      go();
    },
    move(x, y) {
      goal = { x, y };
    },
    drop() {
      goal = { ...home };
      hair.letGo();
      state = "going";
    },
    free() {
      cancelAnimationFrame(frame);
    },
  };
}
