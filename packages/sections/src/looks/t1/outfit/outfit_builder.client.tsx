"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { isOptimizableImageHost } from "../../../helpers/image";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { OutfitAdd, Money } from "./outfit_add.client";
import type { Piece } from "./pieces";
import { outfitString } from "./strings";

/** Plate height over plate width, top to bottom: the three square photos
 *  crop to one body (hem to waist, trouser end to shoe). */
const RATIOS: Record<number, number[]> = { 1: [1], 2: [0.94, 1.08], 3: [0.9, 1.08, 0.64] };
/** Which slice of a square photo a plate keeps. */
const FOCUS: Record<number, string[]> = { 1: ["50% 50%"], 2: ["50% 45%", "50% 0%"], 3: ["50% 45%", "50% 0%", "50% 50%"] };

/** Cut-out pieces are drawn as one dressed figure instead of three plates:
 *  each row's height in figure widths; skin.tsx holds the overlaps. */
const FIGURE = [0.8, 1, 0.5];

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** An underdamped spring from 0 to 1: quick, a small overshoot, settles. */
function spring(t: number): number {
  const w = 8.5;
  const z = 0.68;
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
}
const SPRING_SECONDS = 1.15;

/** What a plate fills on a computer and on a phone, for the photo's file. */
const SWIPED = "(min-width: 1024px) 26vw, 72vw";
const WHOLE = "(min-width: 1024px) 50vw, 100vw";
const HALF = "(min-width: 1024px) 24vw, 50vw";

function Plate({ piece, focus, sizes, first = false, near = false }: { piece: Piece; focus: string; sizes: string; first?: boolean; near?: boolean }) {
  return (
    <Image
      src={piece.image}
      alt={piece.name}
      fill
      loading={first || near ? "eager" : "lazy"}
      fetchPriority={first ? "high" : undefined}
      draggable={false}
      sizes={sizes}
      unoptimized={!isOptimizableImageHost(piece.image)}
      className="object-cover"
      style={{ objectPosition: focus }}
    />
  );
}

export function OutfitBuilderClient({
  strips,
  heading,
  lead,
  addLabel,
  showShuffle,
  locale,
}: {
  strips: Piece[][];
  heading: string;
  lead: boolean;
  addLabel: string;
  showShuffle: boolean;
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  const [picks, setPicks] = useState<number[]>(() => strips.map(() => 0));
  const [spins, setSpins] = useState(0);
  const [near, setNear] = useState(false);
  const scrollers = useRef<Array<HTMLDivElement | null>>([]);
  const frames = useRef<number[]>([]);
  const figure = strips.length === FIGURE.length && strips.every((list) => list.every((p) => isCutOut(p.image)));
  const ratios = figure ? FIGURE : (RATIOS[strips.length] ?? RATIOS[3]);
  const focus = FOCUS[strips.length] ?? FOCUS[3];
  const chosen = strips.map((list, i) => list[picks[i] ?? 0] ?? list[0]);
  const still = strips.every((list) => list.length < 2);
  // Two or three photos and nothing to swipe: they fill the space together,
  // the first one large, instead of standing in rows with empty sides.
  const set = still && !figure && strips.length > 1;
  const sizesOf = (row: number) => (!still || figure ? SWIPED : strips.length > 2 && row > 0 ? HALF : WHOLE);
  const canShuffle = showShuffle && !still;

  // Pieces further along a strip load once the first screen is done, so a
  // fast swipe or a shuffle never travels over an empty plate.
  useEffect(() => {
    const id = window.setTimeout(() => setNear(true), 1500);
    return () => window.clearTimeout(id);
  }, []);

  // The piece crossing a strip's middle line is the chosen one.
  useEffect(() => {
    const watchers = scrollers.current.map((root, row) => {
      if (!root) return null;
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting || !(e.target instanceof HTMLElement)) continue;
            const at = Number(e.target.dataset.plate);
            setPicks((p) => (p[row] === at ? p : p.map((v, i) => (i === row ? at : v))));
          }
        },
        { root, rootMargin: "0px -49.5% 0px -49.5%" },
      );
      root.querySelectorAll("[data-plate]").forEach((el) => io.observe(el));
      return io;
    });
    const running = frames.current;
    return () => {
      watchers.forEach((io) => io?.disconnect());
      running.forEach((id) => cancelAnimationFrame(id));
    };
  }, [strips]);

  const leftOf = (root: HTMLElement, at: number): number => {
    const plate = root.querySelector<HTMLElement>(`[data-plate="${at}"]`);
    return plate ? plate.offsetLeft - (root.clientWidth - plate.offsetWidth) / 2 : root.scrollLeft;
  };

  const release = (row: number) => {
    cancelAnimationFrame(frames.current[row] ?? 0);
    scrollers.current[row]?.style.removeProperty("scroll-snap-type");
  };

  const go = (row: number, at: number) => {
    const root = scrollers.current[row];
    const n = strips[row]?.length ?? 0;
    if (!root || n === 0) return;
    release(row);
    root.scrollTo({ left: leftOf(root, (at + n) % n), behavior: calm() ? "auto" : "smooth" });
  };

  // Snapping would fight the spring, so it is off while a strip travels.
  const spin = (row: number, at: number, delay: number) => {
    const root = scrollers.current[row];
    if (!root) return;
    release(row);
    const from = root.scrollLeft;
    const to = leftOf(root, at);
    if (calm()) {
      root.scrollLeft = to;
      return;
    }
    root.style.scrollSnapType = "none";
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now + delay;
      const t = Math.max(0, now - start) / 1000;
      if (t >= SPRING_SECONDS) {
        root.scrollLeft = to;
        release(row);
        return;
      }
      root.scrollLeft = from + (to - from) * spring(t);
      frames.current[row] = requestAnimationFrame(step);
    };
    frames.current[row] = requestAnimationFrame(step);
  };

  const shuffle = () => {
    setSpins((s) => s + 1);
    strips.forEach((list, row) => {
      if (list.length < 2) return;
      const hop = 1 + Math.floor(Math.random() * (list.length - 1));
      spin(row, ((picks[row] ?? 0) + hop) % list.length, row * 130);
    });
  };

  const bring = (row: number, at: number) => (e: MouseEvent) => {
    // A piece at the side comes to the middle; the one in the middle opens.
    if (picks[row] === at) return;
    e.preventDefault();
    go(row, at);
  };

  const Title = lead ? "h1" : "h2";
  const vars = {
    "--rows": strips.length,
    // The title's length, for the size it can have beside the figure.
    "--len": Math.max(heading.length, 1),
    ...(!figure && { "--sum": ratios.reduce((a, b) => a + b, 0) }),
  } as CSSProperties;

  return (
    <section
      data-outfit-builder={strips.length}
      data-figure={figure || undefined}
      data-still={still || undefined}
      data-set={set ? strips.length : undefined}
      aria-label={heading || addLabel}
      className={cn("t1o-builder", rtl ? "[direction:rtl]" : "[direction:ltr]")}
      style={vars}
    >
      {heading && (
        <Title data-i18n-field="heading_i18n" className="t1o-hint font-bk-body">
          {heading}
        </Title>
      )}
      {strips.map((list, row) => {
        const many = list.length > 1;
        const place = { "--row": row + 1, "--r": ratios[row] } as CSSProperties;
        const plate = { focus: set ? "50% 25%" : focus[row], sizes: sizesOf(row) };
        // Outside the ends stand the pieces from the other end, so the
        // strip never shows an empty side. Pictures only: a tap goes there.
        const ghost = (side: "before" | "after") => {
          const at = side === "before" ? [list.length - 2, list.length - 1] : [0, 1];
          return (
            <div aria-hidden="true" className="t1o-ghosts" data-side={side}>
              {many &&
                at.map((i) => {
                  const n = (i + list.length) % list.length;
                  return (
                    <span key={i} className="t1o-plate t1o-ghost" onClick={() => go(row, n)}>
                      <Plate piece={list[n]} {...plate} near={near} />
                    </span>
                  );
                })}
            </div>
          );
        };
        return (
          <div
            key={row}
            ref={(el) => {
              scrollers.current[row] = el;
            }}
            role="group"
            aria-label={outfitString("row", locale, { n: row + 1 })}
            className="t1o-strip"
            data-strip={row}
            style={place}
            onPointerDown={() => release(row)}
            onWheel={() => release(row)}
          >
            {ghost("before")}
            {list.map((p, at) => (
              <StoreLink
                key={p.id}
                href={p.href}
                data-plate={at}
                data-on={picks[row] === at}
                draggable={false}
                onClick={bring(row, at)}
                className="t1o-plate t1o-live"
              >
                <Plate piece={p} {...plate} first={lead && at === 0} near={near} />
              </StoreLink>
            ))}
            {ghost("after")}
          </div>
        );
      })}
      {figure && <span aria-hidden="true" className="t1o-veil" />}
      <div className="t1o-cells">
      {chosen.map((p, row) => (
        <div key={row} className="t1o-cell">
          <div className="min-w-0" aria-live="polite">
            <p key={p.id} data-i18n-field className="t1o-cell-name font-bk-display">
              {p.name}
            </p>
            <p className="t1o-cell-price font-bk-body">
              <Money amount={p.price} locale={locale} />
              {p.sizes.length > 0 && (
                <span className="t1o-cell-sizes">
                  {p.sizes.map((s) => (
                    <bdi key={s}>{s}</bdi>
                  ))}
                </span>
              )}
            </p>
          </div>
          {(strips[row]?.length ?? 0) > 1 && (
            <div className="t1o-arrows">
              {([-1, 1] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-label={outfitString(d < 0 ? "prev" : "next", locale)}
                  onClick={() => go(row, (picks[row] ?? 0) + d)}
                >
                  <MaterialIcon name={d < 0 === rtl ? "arrow_forward" : "arrow_back"} className="text-xl" />
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      </div>
      <div className="t1o-bar">
        {canShuffle && (
          <button type="button" data-outfit-shuffle onClick={shuffle} aria-label={outfitString("shuffle", locale)} className="t1o-shuffle">
            <span style={{ transform: `rotate(${spins * -180}deg)` }}>
              <MaterialIcon name="cached" className="block text-[28px]" />
            </span>
            <b className="font-bk-body">{outfitString("shuffle", locale)}</b>
          </button>
        )}
        <OutfitAdd key={chosen.map((p) => p.id).join()} pieces={chosen} label={addLabel} locale={locale} />
      </div>
    </section>
  );
}
