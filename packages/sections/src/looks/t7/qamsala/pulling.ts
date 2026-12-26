// How the zip moves: under the finger it goes where the finger goes; let go
// it runs on or back like a sprung thing. The jacket falls open a moment
// behind it and swings a little before it hangs still, and so does the tab.

export interface Ways {
  /** Where the slider rests at the neck and where it ends, from the top. */
  rest: number;
  end: number;
  /** How far each half falls aside. */
  gap: number;
}

export interface Pulling {
  fit(ways: Ways): void;
  /** Comes down from above to the neck, once. */
  arrive(): void;
  hold(): void;
  /** Moved by this much since it was held; `aside` is where the finger pulls the tab. */
  drag(by: number, aside: number): void;
  drop(): void;
  go(open: boolean, now?: boolean): void;
  /** A small tug by itself: this is what a finger can do. */
  tug(): void;
  free(): void;
}

const STEP = 1 / 120;
const SWING_MOST = 0.3;

export function pulling(events: { draw: (at: number, gap: number, swing: number, part: number) => void; onOpen: (open: boolean) => void }): Pulling {
  let ways: Ways = { rest: 0, end: 1, gap: 1 };
  let at = 0;
  let speed = 0;
  let goal = 0;
  let from: number | null = null;
  let finger = 0;
  let gap = 0;
  let gapSpeed = 0;
  let swing = 0;
  let swingSpeed = 0;
  let aim = 0;
  let open = false;
  let frame = 0;
  let before = 0;
  let left = 0;

  const part = () => Math.min(1, Math.max(0, (at - ways.rest) / Math.max(1, ways.end - ways.rest)));
  const draw = () => events.draw(at, gap, swing, part());
  const tell = (now: boolean) => {
    if (now === open) return;
    open = now;
    events.onOpen(now);
  };

  const once = () => {
    const was = at;
    if (from !== null) {
      at += (finger - at) * (1 - Math.exp(-STEP * 42));
      speed += ((at - was) / STEP - speed) * 0.12;
    } else {
      speed += ((goal - at) * 52 - speed * 14.2) * STEP;
      at += speed * STEP;
    }
    // Pulled fast, the cloth is late.
    const wide = ways.gap * (0.9 + 0.1 * part()) * (1 - 0.22 * Math.min(1, Math.abs(speed) / 2200));
    gapSpeed += ((wide - gap) * 96 - gapSpeed * 10.5) * STEP;
    gap = Math.max(1, gap + gapSpeed * STEP);
    swingSpeed += ((aim - swing) * (from !== null ? 420 : 120) - swingSpeed * (from !== null ? 26 : 3.6)) * STEP;
    swing = Math.min(SWING_MOST, Math.max(-SWING_MOST, swing + swingSpeed * STEP));
  };

  const step = (now: number) => {
    frame = 0;
    left += Math.min(0.05, (now - before) / 1000 || STEP * 2);
    before = now;
    for (; left >= STEP; left -= STEP) once();
    const wide = ways.gap * (0.9 + 0.1 * part());
    const still =
      from === null &&
      Math.abs(goal - at) < 0.3 &&
      Math.abs(speed) < 5 &&
      Math.abs(wide - gap) < 0.3 &&
      Math.abs(gapSpeed) < 5 &&
      Math.abs(swing) < 0.002 &&
      Math.abs(swingSpeed) < 0.02;
    if (still) {
      at = goal;
      gap = wide;
      swing = 0;
    }
    draw();
    tell(from === null ? goal === ways.end : part() > 0.7);
    if (!still && (from === null || Math.abs(finger - at) > 0.2 || Math.abs(aim - swing) > 0.003 || Math.abs(gapSpeed) > 2)) wake();
  };
  const wake = () => {
    if (frame) return;
    before = performance.now();
    left = 0;
    frame = requestAnimationFrame(step);
  };

  return {
    fit(next) {
      const was = part();
      const first = ways.end === 1;
      ways = next;
      if (first) return;
      // The window changed: it stays as far down as it was.
      at = ways.rest + was * (ways.end - ways.rest);
      goal = open ? ways.end : ways.rest;
      gap = ways.gap * (0.9 + 0.1 * was);
      draw();
    },
    arrive() {
      at = -ways.rest * 0.4;
      goal = ways.rest;
      gap = ways.gap * 0.5;
      swingSpeed = 2.2;
      wake();
    },
    hold() {
      from = at;
      finger = at;
      speed = 0;
      wake();
    },
    drag(by, aside) {
      if (from === null) return;
      const to = from + by;
      // Above the neck and past the end it gives a little and no more.
      finger = to < ways.rest ? ways.rest - (ways.rest - to) * 0.18 : to > ways.end ? ways.end + (to - ways.end) * 0.12 : to;
      aim = Math.min(SWING_MOST, Math.max(-SWING_MOST, aside));
      wake();
    },
    drop() {
      if (from === null) return;
      const began = from;
      from = null;
      aim = 0;
      const p = part();
      if (Math.abs(speed) > 520) goal = speed > 0 ? ways.end : ways.rest;
      else goal = began < (ways.rest + ways.end) / 2 ? (p > 0.34 ? ways.end : ways.rest) : p > 0.72 ? ways.end : ways.rest;
      wake();
    },
    go(to, now = false) {
      from = null;
      aim = 0;
      goal = to ? ways.end : ways.rest;
      if (now) {
        at = goal;
        speed = 0;
        gap = ways.gap * (0.9 + 0.1 * part());
        gapSpeed = 0;
        draw();
        tell(to);
        return;
      }
      swingSpeed += to ? 1.4 : -1.4;
      wake();
    },
    tug() {
      if (from !== null || goal !== ways.rest) return;
      speed = 520;
      swingSpeed += 2.6;
      wake();
    },
    free() {
      cancelAnimationFrame(frame);
    },
  };
}
