"use client";

// Express hero stage: the product photo fills the top half of the screen,
// edge to edge. Extra photos live in a small deck at its bottom-left that
// rotates on its own; the main photo also advances by itself (paused by touch); tapping the deck slides a row of thumbnails out
// under the photo, and tapping a thumbnail makes it the main photo.

import { memo, useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { cn } from "@scheniders/shared";
import { isOptimizableImageHost } from "../helpers/image";
import { MaterialIcon } from "../helpers/primitives";
import { ClipStage } from "../helpers/clip-mark";
import type { Product } from "../types";
import { readsRtl, xs } from "./text";

/** Main photo advances this often; a touch pauses it for MAIN_PAUSE_MS. */
const MAIN_ROTATE_MS = 4500;
const MAIN_PAUSE_MS = 10000;

const HIDE_SCROLLBAR =
  "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** Computer screens (Tailwind `lg`): the stage sits in its own column, the
 *  photo row is always shown and the deck is hidden. */
const WIDE_QUERY = "(min-width: 1024px)";

function useWideScreen(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(WIDE_QUERY);
    setWide(mq.matches);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

function usePrefersReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}

/** The deck's front card advances every `intervalMs` while it is allowed
 *  to (not paused, motion allowed, tab visible). Isolated + memoized so the
 *  tick never re-renders the order form. */
const ThumbDeck = memo(function ThumbDeck({
  images,
  total,
  intervalMs,
  paused,
  open,
  locale,
  onToggle,
}: {
  /** The photos the deck cycles through (every photo but the one shown). */
  images: string[];
  /** Every photo, the shown one included (the badge count). */
  total: number;
  intervalMs: number;
  paused: boolean;
  open: boolean;
  locale: LocaleCode;
  onToggle: () => void;
}) {
  const [front, setFront] = useState(0);
  const reduce = usePrefersReducedMotion();
  const running = !paused && !reduce && images.length > 1;

  useEffect(() => {
    if (!running) return;
    let id: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (id === null) {
        id = setInterval(() => setFront((f) => (f + 1) % images.length), intervalMs);
      }
    };
    const stop = () => {
      if (id !== null) clearInterval(id);
      id = null;
    };
    const onVis = () => (document.hidden ? stop() : start());
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [running, images.length, intervalMs]);

  // Up to three cards: the front one plus two peeking behind it.
  const stack = [0, 1, 2]
    .slice(0, Math.min(3, images.length))
    .map((d) => (front + d) % images.length);

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={xs("morePhotos", locale, { count: total })}
      className="absolute bottom-4 left-4 z-10 h-[78px] w-[60px] rounded-bk-input lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
    >
      {stack
        .slice()
        .reverse()
        .map((imgIndex) => {
          const depth = stack.indexOf(imgIndex);
          const src = images[imgIndex];
          if (!src) return null;
          return (
            <span
              key={imgIndex}
              aria-hidden="true"
              className="absolute inset-0 overflow-hidden rounded-bk-input border-bk-bold border-bk-surface bg-bk-surface shadow-bk-card transition-[transform,opacity] duration-bk-base ease-out motion-reduce:transition-none"
              style={{
                transform: `translate(${depth * 7}px, ${depth * -5}px) scale(${1 - depth * 0.08})`,
                opacity: depth === 0 ? 1 : 1 - depth * 0.3,
                zIndex: 3 - depth,
              }}
            >
              <Image
                src={src}
                alt=""
                fill
                sizes="60px"
                unoptimized={!isOptimizableImageHost(src)}
                className="object-cover"
              />
            </span>
          );
        })}
      <span
        aria-hidden="true"
        className="absolute -bottom-1.5 -right-1.5 z-10 flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-bk-pill bg-bk-secondary px-1.5 font-bk-display text-[11px] font-black tabular-nums text-bk-on-secondary"
      >
        <MaterialIcon name={open ? "expand_less" : "photo_library"} className="text-[13px]" />
        {total}
      </span>
    </button>
  );
});

export function HeroStage({
  images,
  product,
  alt,
  locale,
  intervalMs,
}: {
  images: string[];
  /** Whose clip plays over the cover, when it has one. */
  product: Pick<Product, "clip">;
  alt: string;
  locale: LocaleCode;
  intervalMs: number;
}) {
  const [active, setActive] = useState(0);
  const [thumbsOpen, setThumbsOpen] = useState(false);
  const wide = useWideScreen();
  // Photos already shown (kept mounted so the crossfade has both sides).
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set([0]));
  // Autoplay stays off until this timestamp (touch / manual pick pauses it).
  const [resumeAt, setResumeAt] = useState(0);
  const reduce = usePrefersReducedMotion();
  const count = images.length;
  const next = count > 1 ? (active + 1) % count : -1;
  const touchX = useRef<number | null>(null);
  // Set after hydration so the first paint is exactly the cover (no extra
  // image in the initial HTML); the next photo is preloaded from here on.
  const [armed, setArmed] = useState(false);
  useEffect(() => setArmed(true), []);

  // The cover holds still while its clip plays over it (helpers/clip-player
  // says when), then the photos go on.
  const stageRef = useRef<HTMLDivElement>(null);
  const [clipPlaying, setClipPlaying] = useState(false);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const on = (e: Event) => setClipPlaying(e instanceof CustomEvent && e.detail === true);
    stage.addEventListener("bk-clip", on);
    return () => stage.removeEventListener("bk-clip", on);
  }, []);

  useEffect(() => {
    if (count < 2 || reduce || thumbsOpen || wide || (clipPlaying && active === 0)) return;
    let id: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (id !== null) clearTimeout(id);
      id = null;
    };
    const schedule = () => {
      stop();
      if (document.hidden) return;
      const wait = Math.max(MAIN_ROTATE_MS, resumeAt - Date.now());
      id = setTimeout(() => {
        setActive((a) => (a + 1) % count);
      }, wait);
    };
    const onVis = () => (document.hidden ? stop() : schedule());
    schedule();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [active, count, reduce, thumbsOpen, wide, resumeAt, clipPlaying]);

  useEffect(() => {
    setSeen((s) => (s.has(active) ? s : new Set(s).add(active)));
  }, [active]);

  const current = images[active] ?? images[0];
  if (!current) return null;
  const pause = () => setResumeAt(Date.now() + MAIN_PAUSE_MS);
  const others = images.filter((_, i) => i !== active);
  // On a computer the photo row is always out (there is room for it).
  const rowOpen = thumbsOpen || wide;
  // On a computer the photos stand in a strip beside the big photo, on the
  // page's outer edge (the right in Arabic), as tall as the photo and
  // scrolling inside it, so every photo is in reach without a sideways row.
  const strip = images.length > 1;
  const rtl = readsRtl(locale);

  return (
    <div
      className={
        strip
          ? cn("lg:grid lg:gap-3", rtl ? "lg:grid-cols-[minmax(0,1fr)_5rem]" : "lg:grid-cols-[5rem_minmax(0,1fr)]")
          : undefined
      }
    >
      <div
        ref={stageRef}
        className={cn(
          "relative h-[50vh] w-full overflow-hidden bg-bk-surface-alt supports-[height:1svh]:h-[50svh] lg:aspect-square lg:h-auto lg:rounded-bk-card lg:supports-[height:1svh]:h-auto",
          strip && !rtl && "lg:col-start-2 lg:row-start-1",
        )}
        onTouchStart={(e) => {
          pause();
          touchX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          touchX.current = null;
          const end = e.changedTouches[0]?.clientX;
          if (start === null || end === undefined || count < 2) return;
          const dx = end - start;
          if (Math.abs(dx) < 40) return;
          setActive((a) => (a + (dx < 0 ? 1 : count - 1)) % count);
          pause();
        }}
      >
        {images.map((src, i) =>
          // Every photo is mounted once so switching is an instant crossfade;
          // only the cover is the LCP candidate (priority), the rest lazy.
          i === active || i === 0 || (armed && i === next) || seen.has(i) ? (
            <Image
              key={src}
              src={src}
              alt={i === active ? alt : ""}
              fill
              priority={i === 0}
              fetchPriority={i === 0 ? "high" : undefined}
              sizes="(min-width: 1024px) 50vw, 100vw"
              unoptimized={!isOptimizableImageHost(src)}
              className={cn(
                "object-cover transition-opacity duration-bk-base motion-reduce:transition-none",
                i === active ? "opacity-100" : "opacity-0",
              )}
            />
          ) : null,
        )}
        {active === 0 && <ClipStage product={product} locale={locale} />}
        {/* Soft scrims so the floating store name / menu and the deck read
            on any photo. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 lg:hidden"
          style={{
            background:
              "linear-gradient(to bottom, color-mix(in srgb, var(--bk-secondary) 35%, transparent), transparent)",
          }}
        />
        {others.length > 0 && (
          <ThumbDeck
            images={others}
            total={images.length}
            intervalMs={intervalMs}
            paused={thumbsOpen}
            open={thumbsOpen}
            locale={locale}
            onToggle={() => setThumbsOpen((o) => !o)}
          />
        )}
        <div data-pdp-hero-end aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px" />
      </div>

      {images.length > 1 && (
        <div
          className={cn(
            "grid transition-[grid-template-rows] duration-bk-base ease-out motion-reduce:transition-none lg:!grid-rows-[1fr] lg:relative",
            !rtl && "lg:col-start-1 lg:row-start-1",
          )}
          style={{ gridTemplateRows: rowOpen ? "1fr" : "0fr" }}
        >
          <div className="min-h-0 overflow-hidden lg:absolute lg:inset-0" inert={!rowOpen}>
            <div
              role="group"
              aria-label={xs("morePhotos", locale, { count: images.length })}
              className={cn(
                "flex gap-2 overflow-x-auto px-4 py-3 lg:h-full lg:flex-col lg:gap-3 lg:overflow-x-hidden lg:overflow-y-auto lg:px-0 lg:py-0",
                HIDE_SCROLLBAR,
              )}
            >
              {images.map((src, i) => (
                <button
                  key={`${i}-${src}`}
                  type="button"
                  onClick={() => {
                    setActive(i);
                    pause();
                  }}
                  aria-pressed={i === active}
                  aria-label={xs("photoOf", locale, { n: i + 1, total: images.length })}
                  className={cn(
                    "relative h-16 w-14 shrink-0 overflow-hidden rounded-bk-input border-bk-bold lg:h-20 lg:w-20 transition-[border-color,opacity] duration-bk-fast motion-reduce:transition-none",
                    i === active ? "border-bk-ink" : "border-transparent opacity-70",
                  )}
                >
                  <Image
                    src={src}
                    alt=""
                    fill
                    sizes="56px"
                    unoptimized={!isOptimizableImageHost(src)}
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
