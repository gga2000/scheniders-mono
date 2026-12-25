// The ride: while the shopper holds, the bike gathers speed and the wall
// goes by; when they let go it rolls on and stops exactly at the next
// thing on the wall. Positions are counted in stops, so a window that
// changes size keeps its place.

import { BIKE } from "./street";

/** Stops a second at full speed, by the width of the screen. */
const topSpeed = (width: number) => (width < 1024 ? 1.9 : 1.25);
/** Stops a second, every second: gathering speed, and slowing down. */
const PUSH = 1.7;
const BRAKE = 1.15;
/** What the counter shows at full speed. */
const TOP_KMH = 25;

export interface RideParts {
  stage: HTMLElement;
  palms: HTMLElement;
  /** The things on the wall, in the order they come. */
  stops: HTMLElement[];
  bike: HTMLElement;
  wheels: HTMLElement[];
  /** The wheels as they look at speed, laid over the still ones. */
  blurs: HTMLElement[];
  counter: HTMLElement;
}

export interface Ride {
  hold(): void;
  release(): void;
  free(): void;
}

/** Where a stop is, in screens from the middle: the next ones come from
 *  the right, the one just passed leaves on the left. */
export function placeOf(stop: number, at: number, count: number): number {
  const ahead = (((stop - at) % count) + count) % count;
  return ahead > count - 1 ? ahead - count : ahead;
}

/** The stop a bike comes to rest at when let go here, at this speed. */
export const restAfter = (at: number, speed: number) => Math.max(Math.floor(at) + 1, Math.ceil(at + (speed * speed) / (2 * BRAKE) - 0.02));

export function rideAlong(parts: RideParts, onRest: (stop: number) => void): Ride {
  const { stage, palms, stops, bike, wheels, blurs, counter } = parts;
  const count = stops.length;
  const still = window.matchMedia("(prefers-reduced-motion:reduce)");
  let at = 0;
  let speed = 0;
  let holding = false;
  let rest: number | null = null;
  let last = 0;
  let frame = 0;
  let width = stage.clientWidth;
  let top = topSpeed(width);
  let palmTile = palms.clientHeight * (1100 / 544);
  const sized = new ResizeObserver(() => {
    width = stage.clientWidth;
    top = topSpeed(width);
    palmTile = palms.clientHeight * (1100 / 544);
    draw(0);
  });
  sized.observe(stage);

  function draw(gain: number) {
    const gone = at * width;
    stops.forEach((el, i) => {
      el.style.transform = `translate3d(${(placeOf(i, at, count) * 100).toFixed(3)}cqw,0,0)`;
    });
    palms.style.transform = `translate3d(${(-(gone % palmTile)).toFixed(1)}px,0,0)`;
    const share = speed / top;
    const turn = gone / ((bike.clientWidth * BIKE.tyre) / 2);
    for (const wheel of wheels) wheel.style.transform = `rotate(${turn.toFixed(3)}rad)`;
    const blurred = Math.min(1, Math.max(0, (share - 0.2) / 0.4));
    for (const blur of blurs) blur.style.opacity = blurred.toFixed(2);
    // The road is not perfectly smooth, and the front lifts under the push.
    const bump = Math.sin(gone / 23) * 1.1 * share + Math.sin(gone / 9.7) * 0.5 * share;
    bike.style.transform = share > 0 ? `translate3d(0,${bump.toFixed(2)}px,0) rotate(${(-gain * 0.9).toFixed(2)}deg)` : "";
    counter.textContent = String(Math.round(share * TOP_KMH));
  }

  function step(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const before = speed;
    if (holding) {
      speed = Math.min(top, speed + PUSH * dt * (1 - (speed / top) * 0.55));
      at += speed * dt;
    } else if (rest !== null) {
      const wanted = Math.sqrt(2 * BRAKE * Math.max(0, rest - at));
      speed = speed < wanted ? Math.min(wanted, speed + PUSH * dt) : wanted;
      at = Math.min(rest, at + speed * dt);
      if (rest - at < 0.0012) {
        at = rest % count;
        speed = 0;
        rest = null;
        draw(0);
        frame = 0;
        onRest(at);
        return;
      }
    }
    draw(dt > 0 ? Math.max(-1, Math.min(1, (speed - before) / dt / PUSH)) : 0);
    frame = requestAnimationFrame(step);
  }

  const start = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  return {
    hold() {
      if (still.matches) {
        at = (Math.round(at) + 1) % count;
        draw(0);
        onRest(at);
        return;
      }
      holding = true;
      rest = null;
      start();
    },
    release() {
      if (!holding) return;
      holding = false;
      rest = restAfter(at, speed);
    },
    free() {
      cancelAnimationFrame(frame);
      sized.disconnect();
    },
  };
}
