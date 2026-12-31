// =====================================================================
// What moves on the look's pages
// =====================================================================
// Plain browser code, no React: each part of a page that moves is found by
// its marker, measured once (and again when the screen changes), and set
// from the scroll position in one frame. The page is right without any of it
// (./journey.styles lays the room out at rest), so nothing here runs before
// the first picture is on the screen.
//
// Looks follow the scroll: the camera, the sun that changes the notes, the
// captions, the road's line. Facts do not: the price and the scores play once
// and stay, so a page at rest never shows half a price.
// Where the phone asks for less motion, the scroll steps between still
// pictures and nothing plays by itself.
// =====================================================================

import { clockText, partOfDay } from "./words";

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Eases in and out between 0 and 1. */
const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const OVER = 1.70158;
/** Rises past 1 and settles on it, as a thing that pops into place. */
const pop = (x: number) => {
  const t = clamp(x) - 1;
  return 1 + (OVER + 1) * t * t * t + OVER * t * t;
};

/** The journey, in screens scrolled: when the camera moves in, each hour of
 *  the scent and the sweep of light that brings it, the way back out, the summary. */
const K = {
  pushA: 0.08,
  pushB: 0.5,
  acts: [
    [0.5, 1.1],
    [1.35, 1.95],
    [2.2, 2.8],
  ],
  sweeps: [
    [0.18, 0.46],
    [1.1, 1.35],
    [1.95, 2.2],
    [2.82, 3.12],
  ],
  pullA: 2.8,
  pullB: 3.15,
  sumA: 3.04,
  sumB: 3.2,
  end: 3.6,
} as const;
/** Where the journey rests when it may not glide: the first view, each hour, the summary. */
const STILLS = [0, 0.8, 1.65, 2.5, 3.4] as const;

/** A day with the scent: three scenes, the two sweeps between them, the bubbles of the last. */
const DAY = {
  length: 2.3,
  holds: [
    [0, 0.5],
    [0.78, 1.28],
    [1.56, 2.3],
  ],
  sweeps: [
    [0.5, 0.78],
    [1.28, 1.56],
  ],
  bubbles: [1.68, 1.82, 1.96],
} as const;
const DAY_STILLS = [0.25, 1.03, 1.93] as const;

/** How soft the edge of a sweep is, in percent of the picture. */
const FEATHER = 18;
/** The tall photos are 9 wide and 16 high. */
const TALL = 16 / 9;

const nearest = (stops: readonly number[], x: number) => stops.reduce((best, s) => (Math.abs(s - x) < Math.abs(best - x) ? s : best), stops[0] ?? 0);

function mask(el: HTMLElement, value: string) {
  el.style.setProperty("-webkit-mask-image", value);
  el.style.setProperty("mask-image", value);
}

/** Uncovers `el` from its upper right corner as `w` goes from 0 to 1.
 *  Answers where the edge of the light is, or -1 while nothing sweeps. */
export function sweep(el: HTMLElement, w: number): number {
  if (w <= 0 || w >= 1) {
    el.style.opacity = w <= 0 ? "0" : "1";
    mask(el, "none");
    return -1;
  }
  const edge = w * (100 + FEATHER);
  mask(el, `linear-gradient(245deg,#000 0%,#000 ${(edge - FEATHER).toFixed(2)}%,transparent ${edge.toFixed(2)}%,transparent 100%)`);
  el.style.opacity = "1";
  return edge;
}

/** The band of sunlight that runs ahead of a sweep. */
export function sunlight(el: HTMLElement | null, edge: number, w: number) {
  if (!el) return;
  if (edge < 0) {
    el.style.opacity = "0";
    return;
  }
  el.style.opacity = (Math.sin(Math.PI * w) * 0.9).toFixed(3);
  el.style.background = `linear-gradient(245deg,rgba(255,243,214,0) ${(edge - 34).toFixed(2)}%,rgba(255,243,214,.42) ${(edge - 9).toFixed(2)}%,rgba(255,243,214,0) ${(edge + 7).toFixed(2)}%)`;
}

/** Fills the three bars over a caption: the hours before are full, this one fills as it passes. */
function bars(caption: HTMLElement, index: number, from: number, to: number, p: number) {
  caption.querySelectorAll<HTMLElement>(".rh-steps b").forEach((bar, n) => {
    bar.style.transform = `scaleX(${(n < index ? 1 : n > index ? 0 : clamp((p - from) / (to - from))).toFixed(3)})`;
  });
}

export interface Env {
  /** The phone asks for less motion. */
  calm: boolean;
  /** One pixel of the 390 wide page, in real pixels. */
  u: number;
  /** The height of the screen as it shows now. */
  vh: number;
  /** Asks for the next frame. */
  request: () => void;
}

export interface Part {
  measure?: () => void;
  update: (now: number) => void;
  /** Still playing by itself: asks for frames without a scroll. */
  busy?: () => boolean;
  destroy?: () => void;
}

export type Maker = (root: HTMLElement, env: Env) => Part | null;

/** Runs the parts of one page block: measures them, sets them on every
 *  scroll, and keeps the frames coming while one of them plays. */
export function run(root: HTMLElement, makers: readonly Maker[]): () => void {
  let frame = 0;
  const env: Env = {
    calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    u: root.clientWidth / 390,
    vh: window.innerHeight,
    request: () => {
      if (!frame) frame = requestAnimationFrame(tick);
    },
  };
  const parts = makers.flatMap((make) => make(root, env) ?? []);
  function tick(now: number) {
    frame = 0;
    for (const part of parts) part.update(now);
    if (parts.some((part) => part.busy?.())) env.request();
  }
  const measure = () => {
    env.u = root.clientWidth / 390;
    env.vh = window.innerHeight;
    for (const part of parts) part.measure?.();
    env.request();
  };
  measure();
  window.addEventListener("scroll", env.request, { passive: true });
  window.addEventListener("resize", measure);
  const sized = new ResizeObserver(measure);
  sized.observe(root);
  // The look's letters change every line's length when they arrive.
  void document.fonts?.ready.then(measure);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", env.request);
    window.removeEventListener("resize", measure);
    sized.disconnect();
    for (const part of parts) part.destroy?.();
  };
}

interface Pose {
  /** The photo's left and top edge on the stage, and its width. */
  x: number;
  y: number;
  w: number;
}

/** The pinned room: the camera, the notes of each hour, their names, the captions, the summary. */
export const stage: Maker = (root, env) => {
  const zone = root.querySelector<HTMLElement>("[data-rh-zone]");
  const room = zone?.querySelector<HTMLElement>("[data-rh-stage]");
  const cam = zone?.querySelector<HTMLElement>("[data-rh-cam]");
  if (!zone || !room || !cam) return null;
  const moving = zone.hasAttribute("data-rh-journey");
  const layers = [...cam.querySelectorAll<HTMLImageElement>("img.rh-l")];
  const sun = cam.querySelector<HTMLElement>("[data-rh-sun]");
  const tags = [...cam.querySelectorAll<HTMLElement>(".rh-tg")].map((el) => ({ el, act: Number(el.dataset.act), n: Number(el.dataset.n) }));
  const captions = [...room.querySelectorAll<HTMLElement>(".rh-capz .rh-c")];
  const summary = room.querySelector<HTMLElement>("[data-rh-sum]");
  const more = room.querySelector<HTMLButtonElement>("[data-rh-go=on]");
  const cap = Number(cam.dataset.cap);
  const ends = Number(cam.dataset.ends);
  // How far down the photo the lowest note's name stands.
  const lowest = Math.max(ends, ...tags.map((t) => parseFloat(t.el.style.top) / 100));

  let rest: Pose = { x: 0, y: 0, w: 1 };
  let close: Pose = rest;
  let end: Pose = rest;
  let wide = 1;
  let high = 1;
  let moreDown = 0;

  const measure = () => {
    cam.style.transform = "";
    if (summary) summary.style.transform = "";
    const box = room.getBoundingClientRect();
    const at = cam.getBoundingClientRect();
    wide = box.width;
    high = Math.min(env.vh, box.height);
    rest = { x: at.left - box.left, y: at.top - box.top, w: at.width };
    // The photo fills the column: its edges need no carrying on.
    room.toggleAttribute("data-rh-full", rest.w >= wide - 0.5);
    if (!moving) return;
    const u = env.u;
    // Moved in: the notes fill the screen between the bar and the captions,
    // their lowest name just over the caption.
    const zoom = clamp((high / u - 299) / ((lowest - cap) * 693.333), 1, 1.34);
    const w = zoom * wide;
    close = { w, x: (wide - w) / 2, y: high - 235 * u - lowest * w * TALL };
    // Back out, under the summary: the bottle moves down, and gets smaller,
    // only as far as the summary's own height asks for.
    end = rest;
    if (summary) {
      const restHigh = rest.w * TALL;
      const under = summary.getBoundingClientRect().bottom - box.top + 10 * u;
      const down = Math.max(0, under - (rest.y + cap * restHigh));
      if (down > 0) {
        const capAt = rest.y + down + cap * restHigh;
        const floor = high - 160 * u;
        const fit = clamp((floor - capAt) / ((ends - cap) * restHigh), 0.6, 1);
        end = { w: rest.w * fit, x: rest.x + (rest.w * (1 - fit)) / 2, y: capAt - cap * restHigh * fit };
      }
    }
    moreDown = end.y + ends * end.w * TALL - (rest.y + ends * rest.w * TALL);
  };

  /** The hours' photos come once the first screen is drawn. */
  let woken = false;
  function wake() {
    if (woken) return;
    woken = true;
    for (const img of layers) {
      const { rhSrc, rhSrcset, rhSizes } = img.dataset;
      if (!rhSrc) continue;
      img.addEventListener("load", env.request, { once: true });
      if (rhSizes) img.sizes = rhSizes;
      if (rhSrcset) img.srcset = rhSrcset;
      img.src = rhSrc;
    }
  }
  const arrived = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
  const idle = moving ? window.setTimeout(wake, 1800) : 0;

  const travel = () => {
    const box = zone.getBoundingClientRect();
    return { top: box.top + window.scrollY, far: box.height - room.offsetHeight, bottom: box.bottom + window.scrollY };
  };
  function go(event: Event) {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-rh-go]");
    if (!button) return;
    const { top, far, bottom } = travel();
    // To the first hour of the scent, or on to the sheet under the room.
    const to = button.dataset.rhGo === "first" ? top + (STILLS[1] / K.end) * far : bottom - 34 * env.u;
    window.scrollTo({ top: to, behavior: env.calm ? "auto" : "smooth" });
  }
  room.addEventListener("click", go);

  return {
    measure,
    update() {
      if (!moving) return;
      const box = zone.getBoundingClientRect();
      if (box.bottom < -40 || box.top > env.vh + 40) return;
      const far = box.height - room.offsetHeight;
      let p = clamp(-box.top / far) * K.end;
      if (p > 0) wake();
      if (env.calm) p = nearest(STILLS, p);

      const moveIn = smooth((p - K.pushA) / (K.pushB - K.pushA));
      const moveOut = smooth((p - K.pullA) / (K.pullB - K.pullA));
      const near = moveIn * (1 - moveOut);
      const [from, to, t] = moveOut > 0 ? [close, end, moveOut] : [rest, close, moveIn];
      const w = lerp(from.w, to.w, t);
      // A slow drift to the side while it is close, never past the photo's edge.
      const reach = Math.min(0.02, Math.max(0, (w / wide - 1) / ((2 * w) / wide)));
      const x = lerp(from.x, to.x, t) + reach * Math.cos((Math.PI * (p - 0.5)) / 0.85) * near * w;
      const y = lerp(from.y, to.y, t);
      const scale = w / rest.w;
      cam.style.transform = `translate3d(${(x - rest.x).toFixed(2)}px,${(y - rest.y).toFixed(2)}px,0) scale(${scale.toFixed(4)})`;

      let edge = -1;
      let lit = 0;
      layers.forEach((layer, i) => {
        const [a, b] = K.sweeps[i] ?? [0, 1];
        // A photo that has not arrived yet stays out of the way.
        const w = arrived(layer) ? clamp((p - a) / (b - a)) : 0;
        const at = sweep(layer, w);
        if (at >= 0) {
          edge = at;
          lit = w;
        }
      });
      sunlight(sun, edge, lit);

      // The first view lifts away as the camera starts to move.
      const here = 1 - clamp((p - 0.05) / 0.17);
      room.style.setProperty("--o", here.toFixed(3));
      room.style.setProperty("--dy", `${((1 - here) * -22).toFixed(1)}px`);
      room.style.setProperty("--sc", (0.6 + 0.4 * here).toFixed(3));
      room.toggleAttribute("data-rh-flown", here <= 0);

      captions.forEach((caption, i) => {
        const [a, b] = K.acts[i] ?? [0, 1];
        const enter = smooth((p - (a - 0.07)) / 0.11);
        const leave = smooth((p - (b - 0.01)) / 0.09);
        caption.style.opacity = Math.min(enter, 1 - leave).toFixed(3);
        caption.style.transform = `translate3d(0,${((1 - enter) * 26 - leave * 22).toFixed(1)}px,0)`;
        bars(caption, i, a, b, p);
      });
      for (const { el, act, n } of tags) {
        const [a, b] = K.acts[act] ?? [0, 1];
        const size = Math.max(0, pop((p - (a + 0.01 + n * 0.045)) / 0.09)) * (1 - clamp((p - (b - 0.03)) / 0.05));
        el.style.opacity = clamp(size * 1.6).toFixed(3);
        // Names keep their size while the photo under them grows.
        el.style.transform = `translate(-50%,-50%) scale(${(size / scale).toFixed(4)})`;
      }
      if (summary) {
        const shown = smooth((p - K.sumA) / (K.sumB - K.sumA));
        summary.style.opacity = shown.toFixed(3);
        summary.style.transform = `translate3d(0,${((1 - shown) * 18).toFixed(1)}px,0)`;
      }
      if (more) {
        const shown = smooth((p - (K.sumB + 0.04)) / 0.1);
        more.style.opacity = shown.toFixed(3);
        more.style.visibility = shown > 0 ? "visible" : "hidden";
        more.style.transform = `translateX(-50%) translateY(${(moreDown + (1 - shown) * 14).toFixed(1)}px)`;
        more.tabIndex = shown > 0.5 ? 0 : -1;
      }
    },
    destroy() {
      window.clearTimeout(idle);
      room.removeEventListener("click", go);
    },
  };
};

/** What rises into view as the page scrolls: headings, cards, the gold disc, the scores. */
export const reveals: Maker = (root, env) => {
  // With less motion asked for, everything simply stands where it is.
  if (env.calm) return null;
  const items = [...root.querySelectorAll<HTMLElement>(".rh-rv,.rh-pop:not([data-rh-ask]),[data-rh-meters]")];
  // What already shows, or lies above, is there from the start: nothing blinks.
  const waiting = items.filter((el) => {
    if (el.getBoundingClientRect().top >= env.vh * 0.93) return true;
    el.classList.add("rh-in");
    return false;
  });
  root.classList.add("rh-live");
  const seen = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("rh-in");
        seen.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -7% 0px" },
  );
  for (const el of waiting) seen.observe(el);

  const asks = [...root.querySelectorAll<HTMLElement>("[data-rh-asks]")].map((box) => ({ box, bubbles: [...box.querySelectorAll<HTMLElement>("[data-rh-ask]")] }));
  const drifting = [...root.querySelectorAll<HTMLElement>("[data-rh-drift]")].flatMap((el) => {
    const within = el.closest<HTMLElement>("section");
    return within ? [{ el, within }] : [];
  });

  return {
    update() {
      for (const { box, bubbles } of asks) {
        const top = box.getBoundingClientRect().top;
        // One after the other, as the photo comes up the screen.
        bubbles.forEach((bubble, n) => bubble.classList.toggle("rh-in", env.vh * 0.5 - top - n * 105 * env.u > 0));
      }
      for (const { el, within } of drifting) {
        const box = within.getBoundingClientRect();
        if (box.bottom < 0 || box.top > env.vh) continue;
        const through = (env.vh - box.top) / (env.vh + box.height);
        el.style.transform = `translate3d(0,${((through - 0.5) * -46 * env.u).toFixed(1)}px,0)`;
      }
    },
    destroy() {
      seen.disconnect();
      root.classList.remove("rh-live");
    },
  };
};

const figures = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** The price: rolls once from the old price to today's, then the saving pops in. */
export const price: Maker = (root, env) => {
  const sheet = root.querySelector<HTMLElement>("[data-rh-price]");
  const roll = sheet?.querySelector<HTMLElement>("[data-rh-roll]");
  if (!sheet || !roll) return null;
  const saving = sheet.querySelector<HTMLElement>("[data-rh-save]");
  const was = Number(roll.dataset.was);
  const now = Number(roll.dataset.now);
  const head = root.querySelector<HTMLElement>("[data-rh-order-head]");
  const order = sheet.querySelector<HTMLElement>("[data-rh-order]");
  const toOrder = (event: Event) => {
    if (!head) return;
    event.preventDefault();
    head.scrollIntoView({ behavior: env.calm ? "auto" : "smooth", block: "start" });
  };
  order?.addEventListener("click", toOrder);

  let started = 0;
  let done = env.calm || !(was > now);
  if (done) saving?.classList.add("rh-in");
  return {
    update(time) {
      if (done) return;
      if (!started) {
        if (sheet.getBoundingClientRect().top >= env.vh * 0.7) return;
        started = time;
      }
      const t = smooth((time - started) / 1150);
      roll.textContent = figures.format(t >= 1 ? now : Math.round((was - (was - now) * t) / 250) * 250);
      if (t >= 0.75) saving?.classList.add("rh-in");
      done = t >= 1;
    },
    busy: () => started > 0 && !done,
    destroy() {
      order?.removeEventListener("click", toOrder);
    },
  };
};

interface Point {
  x: number;
  y: number;
}

/** How far the road's line runs from one point to the next: it leaves and
 *  arrives straight down and swings over half way between them. Worked out
 *  here, not asked of the browser: that walks the whole line for every
 *  question, on every phone that turns. */
export function stretch(from: Point, to: Point): number {
  const half = (from.y + to.y) / 2;
  let long = 0;
  let last = from;
  for (let step = 1; step <= 32; step++) {
    const t = step / 32;
    const r = 1 - t;
    const next = {
      x: from.x * r * r * (r + 3 * t) + to.x * t * t * (t + 3 * r),
      y: from.y * r * r * r + 3 * half * r * t + to.y * t * t * t,
    };
    long += Math.hypot(next.x - last.x, next.y - last.y);
    last = next;
  }
  return long;
}

/** The road: a line through its stops that draws itself as far as the shopper has scrolled. */
export const roads: Maker = (root, env) => {
  const all = [...root.querySelectorAll<HTMLElement>("[data-rh-road]")].flatMap((road) => {
    const box = road.querySelector<HTMLElement>("[data-rh-path]");
    const svg = box?.querySelector<SVGSVGElement>("svg");
    const [ground, line] = svg ? [...svg.querySelectorAll<SVGPathElement>("path")] : [];
    if (!box || !svg || !ground || !line) return [];
    const stops = [...box.querySelectorAll<HTMLElement>("[data-rh-stop]")];
    const dots = stops.map(() => {
      const dot = document.createElement("i");
      dot.className = "rh-dot";
      dot.setAttribute("aria-hidden", "true");
      return box.appendChild(dot);
    });
    return [{ box, svg, ground, line, stops, dots, at: [] as number[], length: 0 }];
  });
  if (all.length === 0) return null;

  return {
    measure() {
      for (const road of all) {
        const frame = road.box.getBoundingClientRect();
        const lane = road.svg.getBoundingClientRect();
        const high = frame.height;
        const u = lane.width / 64;
        road.svg.setAttribute("viewBox", `0 0 ${lane.width.toFixed(2)} ${high.toFixed(2)}`);
        // Through the middle of each stop's first line, swinging from side to side.
        const points = road.stops.map((stop, i) => {
          const first = (stop.firstElementChild ?? stop).getBoundingClientRect();
          return { x: (i % 2 ? 18 : 46) * u, y: first.top + first.height / 2 - frame.top };
        });
        const way = [{ x: 32 * u, y: 0 }, ...points, { x: 32 * u, y: high }];
        let d = "";
        let long = 0;
        // How long the line is when it reaches each point.
        const reach: number[] = [];
        way.forEach((point, i) => {
          const before = way[i - 1];
          if (before) {
            const mid = ((before.y + point.y) / 2).toFixed(1);
            d += ` C${before.x.toFixed(1)},${mid} ${point.x.toFixed(1)},${mid} ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
            long += stretch(before, point);
          } else {
            d = `M${point.x.toFixed(1)},${point.y.toFixed(1)}`;
          }
          reach.push(long);
        });
        road.ground.setAttribute("d", d);
        road.line.setAttribute("d", d);
        road.length = long;
        road.line.style.strokeDasharray = long.toFixed(1);
        road.at = points.map((_, i) => (reach[i + 1] ?? 0) / (long || 1));
        points.forEach((point, i) => {
          const dot = road.dots[i];
          if (!dot) return;
          dot.style.left = `${(lane.left - frame.left + point.x).toFixed(1)}px`;
          dot.style.top = `${point.y.toFixed(1)}px`;
        });
      }
    },
    update() {
      for (const road of all) {
        const frame = road.box.getBoundingClientRect();
        if (frame.bottom < -200 || frame.top > env.vh + 200) continue;
        const drawn = env.calm ? 1 : clamp((env.vh * 0.66 - frame.top) / frame.height);
        road.line.style.strokeDashoffset = (road.length * (1 - drawn)).toFixed(1);
        road.stops.forEach((stop, i) => {
          const at = road.at[i] ?? 0;
          stop.classList.toggle("rh-in", drawn >= at - 0.05);
          road.dots[i]?.classList.toggle("rh-in", drawn >= at - 0.004);
        });
      }
    },
    destroy() {
      for (const road of all) for (const dot of road.dots) dot.remove();
    },
  };
};

type Saver = Navigator & { connection?: { saveData?: boolean } };

/** A day with the scent: three scenes change with the same sweep of light,
 *  the hour runs with the scroll, and each scene's short film plays by itself
 *  while it shows. A film never follows the scroll. */
export const day =
  (words: readonly string[]): Maker =>
  (root, env) => {
    const sheet = root.querySelector<HTMLElement>("[data-rh-day]");
    const pinned = sheet?.querySelector<HTMLElement>("[data-rh-dst]");
    if (!sheet || !pinned) return null;
    const scenes = [...sheet.querySelectorAll<HTMLElement>(".rh-dl")];
    const clips = scenes.map((scene) => scene.querySelector<HTMLVideoElement>("video"));
    const hours = scenes.map((scene) => [Number(scene.dataset.from), Number(scene.dataset.to)] as const);
    const sun = sheet.querySelector<HTMLElement>("[data-rh-daysun]");
    const captions = [...sheet.querySelectorAll<HTMLElement>(".rh-dcap .rh-c")];
    const bubbles = [...pinned.querySelectorAll<HTMLElement>(".rh-bub")];
    const when = sheet.querySelector<HTMLElement>("[data-rh-when]");
    const clock = sheet.querySelector<HTMLElement>("[data-rh-clock]");
    // Photos only: where the phone saves data or wants less motion, and once it has refused to play.
    let photosOnly = env.calm || (navigator as Saver).connection?.saveData === true;
    let showing = false;

    /** `near` 1: the shopper is a few screens away, fetch the first film. 2: the film shows, fetch the rest. */
    function play(active: readonly boolean[], near: number) {
      clips.forEach((clip, i) => {
        if (!clip || photosOnly) return;
        if (near > (i ? 1 : 0) && clip.preload === "none") {
          clip.preload = "auto";
          clip.load();
        }
        if (active[i] && clip.paused) {
          clip.muted = true;
          clip
            .play()
            .then(() => clip.classList.add("rh-on"))
            .catch((error: unknown) => {
              // Stopped by the next scroll: nothing to do. Refused by the phone: the photos stay.
              if (!(error instanceof DOMException) || error.name !== "NotAllowedError") return;
              photosOnly = true;
              for (const other of clips) other?.classList.remove("rh-on");
              env.request();
            });
        }
        if (!active[i] && !clip.paused) {
          clip.pause();
          clip.currentTime = 0;
        }
      });
    }

    return {
      update(time) {
        const box = sheet.getBoundingClientRect();
        const vh = env.vh;
        showing = box.bottom >= -50 && box.top <= vh + 50;
        if (!showing) {
          play([false, false, false], box.top < vh * 2.5 && box.bottom > -vh ? 1 : 0);
          return;
        }
        let p = clamp(-box.top / (box.height - pinned.offsetHeight)) * DAY.length;
        if (env.calm) p = nearest(DAY_STILLS, p);
        // The sheet's round corners flatten as it reaches the top of the screen.
        const corner = (34 * env.u * clamp(box.top / (120 * env.u))).toFixed(1);
        pinned.style.borderRadius = `${corner}px ${corner}px 0 0`;

        let edge = -1;
        let lit = 0;
        DAY.sweeps.forEach(([a, b], i) => {
          const scene = scenes[i + 1];
          if (!scene) return;
          const w = clamp((p - a) / (b - a));
          const at = sweep(scene, w);
          if (at >= 0) {
            edge = at;
            lit = w;
          }
        });
        sunlight(sun, edge, lit);

        // A scene that has no film breathes like a shot held in the hand, on the clock and never on the scroll.
        const held = env.calm
          ? "none"
          : `translate3d(${(4.4 * Math.sin(time / 700) + 1.4 * Math.sin(time / 310)).toFixed(2)}px,${(3.6 * Math.cos(time / 900) + 1.2 * Math.sin(time / 370)).toFixed(2)}px,0) rotate(${(0.3 * Math.sin(time / 1100)).toFixed(3)}deg) scale(${(1.09 + 0.03 * Math.sin(time / 1500)).toFixed(4)})`;
        scenes.forEach((scene, i) => {
          scene.style.transform = clips[i] && !photosOnly ? "none" : held;
        });

        // The morning waits until most of the film is on the screen, so nobody misses him stepping out.
        const on = box.bottom > vh * 0.1;
        const [first, second] = DAY.sweeps;
        play([on && box.top < vh * 0.3 && p < first[1], on && p > first[0] && p < second[1], on && p > second[0]], box.top < vh * 0.5 ? 2 : 1);

        captions.forEach((caption, i) => {
          const [a, b] = DAY.holds[i] ?? [0, 1];
          const enter = i ? smooth((p - (a - 0.06)) / 0.1) : 1;
          const leave = i < 2 ? smooth((p - (b - 0.02)) / 0.1) : 0;
          caption.style.opacity = Math.min(enter, 1 - leave).toFixed(3);
          caption.style.transform = `translate3d(0,${((1 - enter) * 22 - leave * 18).toFixed(1)}px,0)`;
          bars(caption, i, a, b, p);
        });

        // The hour in the corner: it stands a little in each scene and runs through each sweep.
        const [h0, h1, h2] = hours;
        if (h0 && h1 && h2 && clock && when) {
          const legs = [
            [DAY.holds[0][0], DAY.holds[0][1], h0[0], h0[1]],
            [first[0], first[1], h0[1], h1[0]],
            [DAY.holds[1][0], DAY.holds[1][1], h1[0], h1[1]],
            [second[0], second[1], h1[1], h2[0]],
            [DAY.holds[2][0], DAY.holds[2][1], h2[0], h2[1]],
          ] as const;
          let minutes: number = h0[0];
          for (const [a, b, from, to] of legs) if (p >= a) minutes = from + (to - from) * smooth((p - a) / (b - a));
          minutes = Math.round(minutes);
          clock.textContent = clockText(minutes);
          when.textContent = words[["morning", "noon", "afternoon", "night"].indexOf(partOfDay(Math.floor(minutes / 60)))] ?? "";
        }

        bubbles.forEach((bubble, n) => {
          const size = pop((p - (DAY.bubbles[n] ?? 2)) / 0.1);
          bubble.style.opacity = clamp(size * 2).toFixed(3);
          bubble.style.transform = `rotate(${bubble.style.getPropertyValue("--r") || "0deg"}) scale(${Math.max(0, size).toFixed(3)})`;
        });
      },
      busy: () => showing && !env.calm && clips.some((clip) => !clip || photosOnly),
      destroy() {
        for (const clip of clips) clip?.pause();
      },
    };
  };
