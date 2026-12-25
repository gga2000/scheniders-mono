// One watering, start to end: the can lifts off the ledge, tips over the
// pot, water falls, the word on the wall washes off, the plant grows to its
// next rest, and the can goes back. Runs outside React; the component only
// says "again" and is told when the plant has drunk.

import { fallingWater } from "./falling-water";
import { cutWord, wallPainter, type Place } from "./painted-wall";

type Point = readonly [x: number, y: number];

/** One photo of the wall and where things stand on it, in shares of it. */
export interface Scene {
  clip: string;
  /** Seconds in the clip where the plant rests: before, and after each watering. */
  rests: readonly number[];
  word: Place;
  pot: { x: number; half: number; soil: number };
  ledge: number;
  /** The middle of the can: on the ledge, then over the pot for each watering. */
  stands: Point;
  pours: readonly Point[];
}

export interface Parts {
  stage: HTMLElement;
  wall: HTMLCanvasElement;
  rain: HTMLCanvasElement;
  /** Moves the can; the can itself only tips. */
  carrier: HTMLElement;
  can: HTMLElement;
  rose: HTMLElement;
  clip: HTMLVideoElement;
  poster: HTMLImageElement;
}

export interface PlantScene {
  /** Writes a word on the wall; at once, or washed in by the water. */
  say(word: string, washed: boolean): Promise<void>;
  /** Waters the plant for the `next` time. `drank` fires as it starts to grow;
   *  the promise settles when all is still again: false if the clip never came. */
  water(next: number, drank: () => void): Promise<boolean>;
  free(): void;
}

/** The can stands upright at this turn of its photo. */
export const UPRIGHT = 37.3;
const TIPPED = -15;

// Milliseconds into a watering.
const FROM = 880;
const UNTIL = 1950;
const GROWS = 1120;
const BACK = 2800;
const GIVE_UP = 9000;

const share = (ms: number) => ms / BACK;
const still = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;
const saving = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

export function plantScene(
  { stage, wall, rain, carrier, can, rose, clip, poster }: Parts,
  scene: Scene,
  drunk: number,
  onPainted: (painted: boolean) => void,
): PlantScene {
  let alive = true;
  let word = "";
  let turn = 1;
  let turning = 0;
  let frame = 0;
  let last = 0;
  let trip: { began: number; stop: number; grew: boolean; water: ReturnType<typeof fallingWater>; scale: number; drank: () => void; end: (grew: boolean) => void } | null = null;

  const painter = wallPainter(wall, scene.word);
  const family = getComputedStyle(wall).fontFamily;

  const size = () => {
    const { width, height } = stage.getBoundingClientRect();
    const unit = Math.min(window.devicePixelRatio, 2.5, 2200 / Math.max(1, width));
    wall.width = Math.round(width * unit);
    wall.height = Math.round(height * unit);
  };
  const cut = () => cutWord(word, scene.word.w * wall.width, scene.word.h * wall.height, family);
  const seen = () => (clip.readyState >= 2 && clip.currentTime > 0 ? clip : poster.complete && poster.naturalWidth > 0 ? poster : null);

  /** Lays the whole wall again: first time, another size, a photo that came. */
  const lay = () => {
    if (!painter || !alive || !word) return;
    const photo = seen();
    // A turned phone fetches a larger photo first. Until it is there the photo
    // under the canvas and the words over it stand in.
    if (!photo) return onPainted(false);
    size();
    painter.write(cut());
    painter.paint(photo, 1);
    onPainted(true);
  };

  const roseNow = (scale: number, box: DOMRect) => {
    const at = rose.getBoundingClientRect();
    const m = new DOMMatrixReadOnly(getComputedStyle(can).transform);
    const angle = Math.atan2(m.b, m.a);
    return { x: (at.left - box.left) * scale, y: (at.top - box.top) * scale, dx: -Math.cos(angle), dy: -Math.sin(angle) };
  };

  const tick = (now: number) => {
    frame = 0;
    if (!alive) return;
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    if (turning) {
      turn = Math.min(1, (now - turning) / 800);
      if (turn === 1) turning = 0;
    }
    let growing = false;
    if (trip) {
      const at = now - trip.began;
      const box = stage.getBoundingClientRect();
      trip.water.step(dt, at > FROM && at < UNTIL ? roseNow(trip.scale, box) : null);
      const pen = rain.getContext("2d");
      if (pen) {
        pen.clearRect(0, 0, rain.width, rain.height);
        pen.strokeStyle = "#fff6f7";
        trip.water.draw(pen);
      }
      if (!trip.grew && at > GROWS && clip.readyState >= 2) {
        trip.grew = true;
        trip.drank();
        const { stop } = trip;
        // A phone that saves its battery may refuse to play: then it jumps.
        clip.play().catch(() => (clip.currentTime = stop));
      }
      growing = trip.grew;
      if (growing && clip.currentTime >= trip.stop) clip.pause();
      const never = !growing && (clip.error !== null || at > GIVE_UP);
      if (never || (growing && clip.paused && at > BACK && trip.water.dry)) {
        const { end } = trip;
        trip = null;
        end(growing);
      }
    }
    painter?.paint(growing ? clip : null, turn);
    if (trip || turning) frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const fly = (next: number, box: DOMRect) => {
    const [x, y] = scene.pours[next - 1];
    const dx = (x - scene.stands[0]) * box.width;
    const dy = (y - scene.stands[1]) * box.height;
    const unit = carrier.offsetWidth;
    const over = `translate(${dx}px,${dy}px) scale(1.2)`;
    const shadow = (up: number) => `drop-shadow(${0.13 * unit * up}px ${0.17 * unit * up}px ${0.012 * unit * up}px rgb(112 6 50 / ${0.6 * up}))`;
    const last = next === scene.pours.length;
    // The last time it does not go back: its place now belongs to the plant.
    carrier.animate(
      [
        { transform: "none", filter: shadow(0), easing: "cubic-bezier(.35,0,.2,1)" },
        { offset: share(620), transform: over, filter: shadow(1), easing: "linear" },
        { offset: share(2050), transform: over, filter: shadow(1), easing: last ? "cubic-bezier(.6,0,.9,.5)" : "cubic-bezier(.45,0,.25,1)" },
        { transform: last ? `translate(${box.width * 1.1 - scene.stands[0] * box.width + unit}px,${dy}px) scale(1.2)` : "none", filter: shadow(last ? 1 : 0) },
      ],
      { duration: BACK, fill: last ? "forwards" : "none" },
    );
    const turned = (deg: number) => `rotate(${deg}deg)`;
    can.animate(
      [
        { transform: turned(UPRIGHT), easing: "ease-out" },
        { offset: share(420), transform: turned(UPRIGHT - 8), easing: "cubic-bezier(.5,0,.3,1.25)" },
        { offset: share(900), transform: turned(TIPPED), easing: "linear" },
        { offset: share(1900), transform: turned(TIPPED - 4), easing: "cubic-bezier(.4,0,.3,1.1)" },
        { offset: share(2250), transform: turned(UPRIGHT - 6), easing: "ease-in-out" },
        { transform: turned(UPRIGHT) },
      ],
      { duration: BACK, fill: last ? "forwards" : "none" },
    );
  };

  // The clip waits until the page itself is there, and for a finger where
  // the shopper pays by the megabyte.
  const fetchClip = () => {
    if (clip.preload === "auto") return;
    clip.preload = "auto";
    clip.load();
  };
  const later = window.setTimeout(() => !saving() && fetchClip(), 1500);
  const catchUp = () => {
    if (drunk > 0 && !trip) clip.currentTime = scene.rests[drunk];
  };
  const again = () => !trip && lay();
  const lost = () => onPainted(false);
  clip.addEventListener("loadeddata", catchUp, { once: true });
  clip.addEventListener("seeked", again);
  poster.addEventListener("load", again);
  wall.addEventListener("webglcontextlost", lost);
  let width = stage.clientWidth;
  const watch = new ResizeObserver(() => {
    if (stage.clientWidth === width) return;
    width = stage.clientWidth;
    lay();
  });
  watch.observe(stage);
  if (drunk > 0) fetchClip();

  return {
    async say(next, washed) {
      await document.fonts?.load(`700 96px ${family}`, next).catch(() => undefined);
      if (!alive) return;
      const first = word === "";
      word = next;
      if (first || !washed) return lay();
      painter?.write(cut());
      turn = 0;
      turning = performance.now();
      wake();
    },
    water(next, drank) {
      drunk = next;
      const stop = scene.rests[next];
      if (still()) {
        fetchClip();
        clip.currentTime = stop;
        drank();
        return Promise.resolve(true);
      }
      // A play asked for by the finger itself is what lets the later one through.
      fetchClip();
      clip.play().then(() => !trip?.grew && clip.pause(), () => undefined);
      const box = stage.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio, 2);
      rain.width = Math.round(box.width * scale);
      rain.height = Math.round(box.height * scale);
      const { pot, ledge } = scene;
      return new Promise((end) => {
        trip = {
          began: performance.now(),
          stop,
          grew: false,
          scale,
          drank,
          end,
          water: fallingWater({ unit: carrier.offsetWidth * scale, pot: pot.x * rain.width, half: pot.half * rain.width, soil: pot.soil * rain.height, ledge: ledge * rain.height }),
        };
        fly(next, box);
        wake();
      });
    },
    free() {
      alive = false;
      cancelAnimationFrame(frame);
      clearTimeout(later);
      watch.disconnect();
      clip.removeEventListener("loadeddata", catchUp);
      clip.removeEventListener("seeked", again);
      poster.removeEventListener("load", again);
      wall.removeEventListener("webglcontextlost", lost);
      painter?.free();
    },
  };
}
