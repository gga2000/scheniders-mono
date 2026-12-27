"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { lettersOf } from "../../t7/gl";
import { HeroWords, TwoTitles } from "../hero";
import { pictureOf } from "../picture";
import { buzz, clamp, useFrames, useStill } from "../press";
import { fillPool, type Pool, type PoolWatch } from "./water";
import { wordsOf } from "./on-floor";

/** Where the watch hangs: on a phone under the words, on a computer beside them. */
const homeOf = (pool: Pool) =>
  pool.size.x > pool.size.y ? { x: pool.size.x * 0.71, y: pool.size.y * 0.5 } : { x: pool.size.x * 0.52, y: Math.max(0.7, pool.size.y * 0.4) };

/** A short screen gets a smaller scene, so nothing in it is cut. */
const sceneOf = (width: number, height: number) => Math.min(width, height / (width < 760 ? 1.75 : 1.3));

const WATCH: Omit<PoolWatch, "image"> = { scale: 0.51, turn: -0.32, rest: -0.5, dial: [-0.042, 0.0177], radius: 0.33 };

/** How long after the splash the second title comes up. */
const STILL_TICKING = 1500;

export interface DropProps {
  photos: { floor: string; floorWide: string; watch: string };
  splash: string;
  /** The same scene as a photo: it is there before the water is, and stays on
   *  a phone that cannot draw any. */
  poster: ReactNode;
  heading: string;
  doneHeading: string;
  hint: string;
  cta: string;
  href: string;
  rtl: boolean;
}

/** The splash, asked for with the first touch, as a phone only plays what a
 *  finger asked for. */
function splashOf(src: string) {
  let sound: { context: AudioContext; noise: Promise<AudioBuffer | null> } | null = null;
  return {
    ready: () => {
      if (sound) return;
      const context = new AudioContext();
      const noise = fetch(src)
        .then((answer) => answer.arrayBuffer())
        .then((bytes) => context.decodeAudioData(bytes))
        // Without it the scene is silent, which is all that is lost.
        .catch(() => null);
      sound = { context, noise };
    },
    play: async () => {
      const buffer = await sound?.noise;
      if (!sound || !buffer) return;
      const source = sound.context.createBufferSource();
      source.buffer = buffer;
      source.connect(sound.context.destination);
      source.start();
    },
  };
}

/**
 * A watch hangs over a pool. Hold it and carry it, let go and it falls in with
 * a splash, sinks to the tiles and goes on ticking. Touch the water anywhere
 * else and it ripples.
 */
export function Drop({ photos, splash, poster, heading, doneHeading, hint, ...words }: DropProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const pool = useRef<Pool>(null);
  const held = useRef<{ dx: number; dy: number; since: number }>(null);
  const last = useRef<{ x: number; y: number }>(null);
  const idle = useRef(0);
  const sound = useMemo(() => splashOf(splash), [splash]);
  const still = useStill();
  const [live, setLive] = useState(false);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState(false);
  const { floor, floorWide, watch } = photos;

  const wake = useFrames(box, (ms) => {
    const water = pool.current;
    if (!water) return false;
    idle.current += ms;
    if (idle.current > 2600 && !held.current) {
      idle.current = 0;
      water.drop(Math.random() * water.size.x, Math.random() * water.size.y, 0.03, -0.12);
    }
    water.run(ms);
    water.paint(ms);
    const { pose, size } = water;
    if (grip.current) grip.current.style.translate = `${(pose.x / size.x) * 100}cqw ${(1 - pose.y / size.y) * 100}cqh`;
    return true;
  });

  // The water is drawn once the page itself is there.
  useEffect(() => {
    if (still) return;
    let gone = false;
    let ticking = 0;
    const start = async () => {
      const title = box.current?.closest("section")?.querySelector<HTMLElement>(".bk-h5-title");
      const wide = window.matchMedia("(min-width:760px)").matches;
      const [, tiles, image] = await Promise.all([title && lettersOf(title), pictureOf(wide ? floorWide : floor), pictureOf(watch)]);
      if (gone || !canvas.current) return;
      const water = fillPool(canvas.current, {
        floor: tiles,
        watch: { ...WATCH, image },
        sceneOf,
        onLand: () => {
          void sound.play();
          buzz([14, 60, 8]);
          ticking = window.setTimeout(() => setDone(true), STILL_TICKING);
        },
      });
      if (!water) return;
      Object.assign(water.pose, homeOf(water));
      pool.current = water;
      setLive(true);
      wake.current();
    };
    // A photo that does not arrive leaves the poster, which shows the same.
    const id = window.setTimeout(() => void start().catch(() => undefined), 300);
    return () => {
      gone = true;
      pool.current = null;
      window.clearTimeout(id);
      window.clearTimeout(ticking);
    };
  }, [still, floor, floorWide, watch, sound, wake]);

  // The title is painted on the tiles, again whenever it changes or moves.
  useEffect(() => {
    const room = canvas.current;
    if (!live || !room) return;
    const print = () => {
      const title = room.closest("section")?.querySelector<HTMLElement>(`.bk-h5-say>span:${done ? "last" : "first"}-child`);
      if (title) pool.current?.say(wordsOf(title, room.getBoundingClientRect()));
    };
    let width = room.clientWidth;
    const watcher = new ResizeObserver(() => {
      if (room.clientWidth === width) return;
      width = room.clientWidth;
      print();
      if (pool.current && !held.current && pool.current.mode === "hang") Object.assign(pool.current.pose, homeOf(pool.current));
    });
    print();
    watcher.observe(room);
    document.fonts.addEventListener("loadingdone", print);
    return () => {
      watcher.disconnect();
      document.fonts.removeEventListener("loadingdone", print);
    };
  }, [live, done, heading, doneHeading]);

  const placeOf = (event: PointerEvent) => {
    const water = pool.current;
    const area = box.current?.getBoundingClientRect();
    if (!water || !area) return null;
    return { x: ((event.clientX - area.left) / area.width) * water.size.x, y: ((area.bottom - event.clientY) / area.height) * water.size.y };
  };

  const lift = (event: PointerEvent) => {
    const water = pool.current;
    const place = placeOf(event);
    if (!water || !place) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    sound.ready();
    setTouched(true);
    held.current = { dx: water.pose.x - place.x, dy: water.pose.y - place.y, since: performance.now() };
    if (water.mode !== "hang") water.lift();
  };
  const carry = (event: PointerEvent) => {
    const water = pool.current;
    const place = placeOf(event);
    if (!water || !place || !held.current) return;
    event.stopPropagation();
    water.pose.x = clamp(place.x + held.current.dx, 0.15, water.size.x - 0.15);
    water.pose.y = clamp(place.y + held.current.dy, 0.45, water.size.y - 0.45);
  };
  const letGo = () => {
    const water = pool.current;
    if (!water || !held.current) return;
    // One that lay on the floor is lifted clear of the water first.
    const wait = water.pose.height > 0.6 ? 0 : Math.max(0, 260 - (performance.now() - held.current.since));
    held.current = null;
    window.setTimeout(water.let, wait);
  };

  const ripple = (event: PointerEvent) => {
    const water = pool.current;
    const place = placeOf(event);
    if (!water || !place) return;
    const from = last.current;
    if (event.type === "pointerdown") water.drop(place.x, place.y, 0.05, -0.5);
    else if (!from || Math.hypot(place.x - from.x, place.y - from.y) < 0.03) return;
    else water.drop(place.x, place.y, 0.045, -0.22);
    idle.current = 0;
    last.current = place;
  };

  return (
    <div className="bk-dw-pool" data-live={live || undefined} data-touched={touched || undefined}>
      <div className="bk-dw-poster">{poster}</div>
      <div ref={box} className="bk-dw-water" onPointerDown={ripple} onPointerMove={ripple}>
        <canvas ref={canvas} aria-hidden="true" />
        {live && (
          <button
            ref={grip}
            type="button"
            className="bk-dw-grip"
            aria-label={hint}
            onPointerDown={lift}
            onPointerMove={carry}
            onPointerUp={letGo}
            onPointerCancel={letGo}
            onClick={(event) => {
              // From a keyboard: no finger held it.
              if (event.detail === 0) pool.current?.let();
            }}
          />
        )}
      </div>
      <HeroWords {...words} heading={<TwoTitles heading={heading} doneHeading={doneHeading} done={done} />}>
        <p className={cn("bk-h5-hint bk-dw-hint", !live && "invisible")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v12M6.5 10l5.5 5.5 5.5-5.5M3 20.5c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0" />
          </svg>
          {hint}
        </p>
      </HeroWords>
    </div>
  );
}
