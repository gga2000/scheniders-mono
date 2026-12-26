// The ribbon on the gift. It is a short film of a real one coming undone, and
// the finger holds the film: pulling the tail down runs it on, giving way runs
// it back. Past half way the bow is loose and the rest falls off by itself.
// Backwards the same film ties the next gift.

export interface Bow {
  grab(y: number): void;
  drag(y: number): void;
  drop(): void;
  /** Pulls it off without a finger. */
  pull(): void;
  tie(): Promise<void>;
  free(): void;
}

export interface BowPlan {
  /** Seconds into the film: where the tail starts to move, where the bow can
   *  no longer hold, where the ribbon is gone. */
  moves: number;
  loose: number;
  gone: number;
  /** How far the finger goes from the first to the second, css pixels. */
  reach: number;
}

type Way = "waiting" | "held" | "back" | "falling" | "off" | "tying";

export function bowFilm(film: HTMLVideoElement, plan: BowPlan, on: { touched: () => void; gone: () => void }): Bow {
  let way: Way = "waiting";
  /** Where the film should be, and where it is on its way there. */
  let want = 0;
  let at = 0;
  let from = 0;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let tied: (() => void) | null = null;

  const show = () => {
    // One picture at a time: a phone that is still finding the last one is not asked again.
    if (!film.seeking && film.readyState >= 1 && Math.abs(film.currentTime - at) > 0.02) film.currentTime = at;
  };

  const step = (now: number) => {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;
    if (way === "waiting") {
      // The tail gives a little by itself: this part moves, take hold of it.
      const beat = clock % 3.6;
      want = beat < 1 ? plan.moves + 0.17 * Math.sin(Math.PI * beat) ** 2 : plan.moves;
      at = want;
    } else if (way === "held") at += (want - at) * (1 - Math.exp(-dt * 22));
    else if (way === "back") {
      at -= dt * 3.2;
      if (at <= plan.moves) {
        at = plan.moves;
        way = "waiting";
        clock = 0;
      }
    } else if (way === "falling") {
      // Played, not stepped, wherever the browser lets it: that is smoothest.
      if (film.paused) at += dt * 1.35;
      else at = film.currentTime;
      if (at >= plan.gone) {
        film.pause();
        at = plan.gone;
        way = "off";
        on.gone();
      }
    } else if (way === "tying") {
      at -= dt * 3;
      if (at <= plan.moves) {
        at = plan.moves;
        way = "waiting";
        clock = 0;
        tied?.();
        tied = null;
      }
    }
    if (film.paused) show();
    if (way !== "off") wake();
    else last = 0;
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(step);
  };

  const fall = () => {
    way = "falling";
    on.touched();
    film.playbackRate = 1.35;
    // Refused (a phone saving its battery): the film is stepped instead.
    film.play().catch(() => film.pause());
    wake();
  };

  let seen = true;
  const watch = new IntersectionObserver((all) => {
    seen = all.some((s) => s.isIntersecting);
    if (seen) wake();
    else if (way === "waiting") {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    }
  });
  watch.observe(film);
  wake();

  return {
    grab: (y) => {
      if (way === "falling" || way === "off" || way === "tying") return;
      way = "held";
      from = y - ((Math.max(at, plan.moves) - plan.moves) / (plan.loose - plan.moves)) * plan.reach;
      on.touched();
      wake();
    },
    drag: (y) => {
      if (way !== "held") return;
      want = plan.moves + Math.max(0, Math.min(1.15, (y - from) / plan.reach)) * (plan.loose - plan.moves);
      if (want > plan.loose) fall();
      wake();
    },
    drop: () => {
      if (way !== "held") return;
      if ((want - plan.moves) / (plan.loose - plan.moves) > 0.45) fall();
      else way = "back";
      wake();
    },
    pull: () => {
      if (way !== "falling" && way !== "off") fall();
    },
    tie: () =>
      new Promise((done) => {
        tied = done;
        way = "tying";
        wake();
      }),
    free: () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      film.pause();
    },
  };
}
