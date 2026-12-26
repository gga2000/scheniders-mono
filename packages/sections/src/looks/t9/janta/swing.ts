// Things that hang from a strap. When the strap runs they lag behind it, and
// when it stops they swing out, each a little slower or faster than the next.

import { quiet } from "../gl";

interface Charm {
  el: HTMLElement;
  turn: number;
  spin: number;
  /** How hard it pulls itself straight: a short one more than a long one. */
  pull: number;
}

/** How far a thing leans for how fast the strap runs. */
const LAG = 0.00032;
const MOST = 0.32;

export function swinging(rail: HTMLElement): { nudge(el: Element | null, by: number): void; free(): void } {
  const still = quiet();
  const off = new AbortController();
  const charms: Charm[] = [...rail.querySelectorAll<HTMLElement>("[data-charm]")].map((el, i) => ({ el, turn: 0, spin: 0, pull: 44 + ((i * 7) % 5) * 5 }));
  let x = rail.scrollLeft;
  let speed = 0;
  let last = 0;
  let frame = 0;

  const step = (now: number) => {
    frame = 0;
    const dt = Math.min(0.034, last ? (now - last) / 1000 : 0.016);
    last = now;
    speed += ((rail.scrollLeft - x) / dt - speed) * Math.min(1, dt * 18);
    x = rail.scrollLeft;
    const lean = Math.max(-MOST, Math.min(MOST, -speed * LAG));
    let busy = Math.abs(speed) > 4;
    for (const charm of charms) {
      charm.spin += ((lean - charm.turn) * charm.pull - charm.spin * 2.1) * dt;
      charm.turn += charm.spin * dt;
      charm.el.style.transform = `rotate(${charm.turn.toFixed(4)}rad)`;
      busy ||= Math.abs(charm.spin) > 0.006 || Math.abs(charm.turn) > 0.003;
    }
    if (busy) wake();
    else last = 0;
  };
  const wake = () => {
    if (!frame && !still) frame = requestAnimationFrame(step);
  };
  rail.addEventListener("scroll", wake, { signal: off.signal, passive: true });

  return {
    nudge: (el, by) => {
      const charm = charms.find((c) => c.el === el);
      if (!charm) return;
      charm.spin += by;
      wake();
    },
    free: () => {
      off.abort();
      cancelAnimationFrame(frame);
    },
  };
}
