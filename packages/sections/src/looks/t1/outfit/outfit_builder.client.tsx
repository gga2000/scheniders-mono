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
import { Fit, posterLines } from "../../../helpers/fit";
import { Money } from "../pick.client";
import type { Piece } from "../piece";
import { OutfitAdd } from "./outfit_add.client";
import { outfitString } from "./strings";

/** Cut-out pieces are drawn as one dressed figure: each row's height in
 *  figure widths, top to bottom. skin.tsx holds the overlaps. */
const FIGURE = [0.8, 1, 0.5];

/** Letters in one line of the poster: on a phone it is one or two lines
 *  over the figure, on a computer a stack of short ones behind it. */
const PHONE_LINE = 13;
const WIDE_LINE = 5;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The piece under a strip's middle line, or -1 while the strip is folded
 *  away (a hidden editor frame) and has no middle. */
function middleOf(strip: HTMLElement): number {
  const box = strip.getBoundingClientRect();
  if (box.width === 0) return -1;
  const mid = box.left + box.width / 2;
  return [...strip.querySelectorAll("[data-plate]")].findIndex((el) => {
    const r = el.getBoundingClientRect();
    return r.left <= mid && r.right >= mid;
  });
}

/** An underdamped spring from 0 to 1: quick, a small overshoot, settles. */
function spring(t: number): number {
  const w = 8.5;
  const z = 0.68;
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
}
const SPRING_SECONDS = 1.15;

/** What a photo fills, for the file it loads: the dressed figure, a photo
 *  with the stage to itself, or one of two or three beside each other. */
const SIZES = {
  figure: "(min-width: 1024px) 26vw, 62vw",
  whole: "(min-width: 1024px) 36vw, 100vw",
  part: "(min-width: 1024px) 34vw, 58vw",
};

function Photo({ piece, sizes, first = false, near = false }: { piece: Piece; sizes: string; first?: boolean; near?: boolean }) {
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
  const thumbs = useRef<Array<HTMLDivElement | null>>([]);
  const frames = useRef<number[]>([]);
  // Cut out, the pieces dress one figure; ordinary photos stand side by side.
  const figure = strips.length === FIGURE.length && strips.every((list) => list.every((p) => isCutOut(p.image)));
  const chosen = strips.map((list, i) => list[picks[i] ?? 0] ?? list[0]);
  const still = strips.every((list) => list.length < 2);
  const sizes = figure ? SIZES.figure : strips.length === 1 ? SIZES.whole : SIZES.part;

  // Pieces further along a strip load once the first screen is done, so a
  // fast swipe or a shuffle never travels over an empty plate.
  useEffect(() => {
    const id = window.setTimeout(() => setNear(true), 1500);
    return () => window.clearTimeout(id);
  }, []);

  // The piece on a strip's middle line is the chosen one. The observer only
  // says that something crossed the line; which one is read off the strip.
  useEffect(() => {
    const watchers = scrollers.current.map((root, row) => {
      if (!root) return null;
      const io = new IntersectionObserver(
        () => {
          const at = middleOf(root);
          if (at >= 0) setPicks((p) => (p[row] === at ? p : p.map((v, i) => (i === row ? at : v))));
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

  // The chosen piece's small photo stays in sight of its row.
  useEffect(() => {
    thumbs.current.forEach((row) => {
      const on = row?.querySelector<HTMLElement>("[aria-pressed=true]");
      if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: calm() ? "auto" : "smooth" });
    });
  }, [picks]);

  const leftOf = (root: HTMLElement, at: number): number => {
    const plate = root.querySelector<HTMLElement>(`[data-plate="${at}"]`);
    if (!plate) return root.scrollLeft;
    // A garment stands in the middle; a photo starts where the line starts.
    const spare = root.clientWidth - plate.offsetWidth;
    return plate.offsetLeft - (figure ? spare / 2 : rtl ? spare : 0);
  };

  const release = (row: number) => {
    cancelAnimationFrame(frames.current[row] ?? 0);
    scrollers.current[row]?.style.removeProperty("scroll-snap-type");
  };

  // Snapping would fight the spring, so it is off while a strip travels.
  const spin = (row: number, at: number, delay = 0) => {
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
    spin(row, at);
  };

  const Title = lead ? "h1" : "h2";
  const lines = posterLines(heading, PHONE_LINE, 2);
  const stack = posterLines(heading, WIDE_LINE, 3);

  return (
    <section
      data-outfit-builder={strips.length}
      data-lead={lead || undefined}
      data-shape={figure ? "figure" : "board"}
      aria-label={heading || addLabel}
      className={cn("t1o-builder", rtl ? "[direction:rtl]" : "[direction:ltr]")}
      style={{ "--rows": strips.length, "--lines": lines.length, "--stack": stack.length } as CSSProperties}
    >
      <div className="t1o-stage">
        {heading && (
          <Title className="t1o-poster font-bk-display">
            <span className="t1o-poster-lines">
              {lines.map((line, i) => (
                <Fit key={i} text={line} field={lines.length === 1 ? "heading_i18n" : undefined} />
              ))}
            </span>
            <span className="t1o-poster-stack">
              {stack.map((line, i) => (
                <Fit key={i} text={line} ghost />
              ))}
            </span>
          </Title>
        )}
        <div className="t1o-figure">
          <div className="t1o-strips">
            {figure && <i aria-hidden="true" className="t1o-floor" />}
            {strips.map((list, row) => {
              // Outside the ends stand the pieces from the other end, so the
              // strip never shows an empty side. Pictures only.
              const ghost = (side: "before" | "after") => {
                const n = side === "before" ? list.length - 1 : 0;
                return (
                  <span aria-hidden="true" className="t1o-ghosts" data-side={side}>
                    {list.length > 1 && (
                      <span className="t1o-plate" onClick={() => spin(row, n)}>
                        <Photo piece={list[n]} sizes={sizes} near={near} />
                      </span>
                    )}
                  </span>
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
                  data-many={list.length > 1 || undefined}
                  style={{ "--row": row + 1, "--r": FIGURE[row] } as CSSProperties}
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
                      <Photo piece={p} sizes={sizes} first={lead && at === 0} near={near} />
                    </StoreLink>
                  ))}
                  {ghost("after")}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="t1o-panel font-bk-body">
        <div className="t1o-rows">
          {chosen.map((p, row) => {
            const list = strips[row] ?? [];
            return (
              <div key={row} className="t1o-row">
                <div aria-live="polite" className="t1o-who">
                  <StoreLink key={p.id} href={p.href} data-i18n-field className="t1o-name">
                    {p.name}
                  </StoreLink>
                  <span className="t1o-cost">
                    <Money amount={p.price} locale={locale} className="t1o-price" />
                    {list.length > 1 && (
                      <button type="button" onClick={() => spin(row, ((picks[row] ?? 0) + 1) % list.length)} aria-label={outfitString("next", locale)} className="t1o-next">
                        <MaterialIcon name="swap_horiz" className="text-xl" />
                      </button>
                    )}
                  </span>
                </div>
                {list.length > 1 ? (
                    <div
                      ref={(el) => {
                        thumbs.current[row] = el;
                      }}
                      className="t1o-thumbs"
                    >
                      {list.map((x, at) => (
                        <button key={x.id} type="button" aria-pressed={picks[row] === at} aria-label={x.name} onClick={() => spin(row, at)}>
                          <Image
                            src={x.image}
                            alt=""
                            fill
                            sizes="120px"
                            unoptimized={!isOptimizableImageHost(x.image)}
                            className={isCutOut(x.image) ? "object-contain" : "object-cover"}
                          />
                        </button>
                      ))}
                    </div>
                ) : (
                  p.sizes.length > 0 && (
                    <p className="t1o-sizes">
                      {p.sizes.map((s) => (
                        <bdi key={s}>{s}</bdi>
                      ))}
                    </p>
                  )
                )}
              </div>
            );
          })}
        </div>
        <div className="t1o-bar">
          <OutfitAdd key={chosen.map((p) => p.id).join()} pieces={chosen} label={addLabel} locale={locale} />
          {showShuffle && !still && (
            <button type="button" data-outfit-shuffle onClick={shuffle} aria-label={outfitString("shuffle", locale)} className="t1o-shuffle">
              <span style={{ transform: `rotate(${spins * -180}deg)` }}>
                <MaterialIcon name="cached" className="block text-[32px]" />
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
