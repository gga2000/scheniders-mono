"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { ScenePhoto } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { tell } from "../tell";
import { Halves } from "./halves";
import { openingJacket, type Jacket } from "./opening";
import { pulling, type Pulling } from "./pulling";
import { MEET, PHOTOS, SLIDER } from "./zip";

// `--one` is a pixel of the leather photo as it lies on the page: the zip in
// the photo, its slider and the word that steps aside for it all follow it.
const CSS = `
.jacket-zip{--tall:clamp(33rem,calc(100svh - var(--above,2.25rem)),60rem);--one:max(calc(100vw / 1536),calc(var(--tall) / 2736));height:var(--tall)}
@media (min-width:1024px){.jacket-zip{--tall:clamp(36rem,calc(100svh - var(--above,2.25rem)),68rem);--one:max(calc(100vw / 2736),calc(var(--tall) / 1536))}}
.zip-slider{width:calc(var(--one)*${SLIDER.wide});height:calc(var(--one)*${((SLIDER.wide * SLIDER.tab) / SLIDER.w).toFixed(1)});transform:translate3d(-50%,-150%,0)}
.zip-slider:focus-visible{outline:none}
.zip-slider:focus-visible img{filter:drop-shadow(0 0 6px #fff)}
.zip-slider img{filter:drop-shadow(0 calc(var(--one)*22) calc(var(--one)*22) rgb(0 0 0/.6))}
.zip-tab{transform-origin:50% ${((SLIDER.pivot[1] / SLIDER.tab) * 100).toFixed(2)}%;will-change:transform}
.jacket-inside{transform:scale(calc(.9 + var(--in,0)*.1))}
@media (prefers-reduced-motion:reduce){.jacket-inside{transform:none}}
`;

export function JacketZipClient({ word, inside, shop, locale }: { word: string; inside: string; shop: { label: string; href: string } | null; locale: LocaleCode }) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const slider = useRef<HTMLButtonElement>(null);
  const tab = useRef<HTMLSpanElement>(null);
  const zip = useRef<Pulling | null>(null);
  const finger = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** Touched by the shopper: it does nothing by itself any more. */
  const known = useRef(false);
  const rtl = readsRtl(locale);
  const arabic = /\p{Script=Arabic}/u.test(word);
  const stretch = arabic ? 1.02 : 1.22;

  useEffect(() => {
    const [box, el, leather, words, handle, swings, cover] = [section.current, canvas.current, still.current?.querySelector("img"), title.current, slider.current, tab.current, still.current];
    if (!box || !el || !leather || !words || !handle || !swings || !cover) return;
    const left = new AbortController();
    let jacket: Jacket | null = null;
    let body = 0;
    /** A wide window opens rounder, to leave room for the words. */
    let steeper = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const moves = pulling({
      draw(at, gap, swing, part) {
        handle.style.transform = `translate3d(-50%,${(at - body * MEET).toFixed(2)}px,0)`;
        swings.style.transform = `rotate(${swing.toFixed(4)}rad)`;
        box.style.setProperty("--in", part.toFixed(4));
        if (jacket) jacket.show(at, gap, 0.92 + part * steeper);
        // A phone that cannot draw the leather cuts the photo open instead.
        else cover.style.clipPath = `polygon(0 0,calc(50% - ${gap}px) 0,50% ${at}px,calc(50% + ${gap}px) 0,100% 0,100% 100%,0 100%)`;
      },
      onOpen: setOpen,
    });
    zip.current = moves;
    const fit = () => {
      const { width, height } = box.getBoundingClientRect();
      body = (handle.offsetWidth * SLIDER.body) / SLIDER.w;
      const bar = width < 1024 ? 64 : 96;
      steeper = width < 1024 ? 0.12 : 0.5;
      moves.fit({ rest: bar + body * MEET + (width < 1024 ? 46 : 22), end: height - body * 0.78, gap: Math.min(width * 0.335, 150 + width * 0.165) });
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const seen = new IntersectionObserver(([it]) => {
      if (!it.isIntersecting || known.current || calm) return;
      seen.disconnect();
      const unless = (wait: number, act: () => void) => timers.push(setTimeout(() => !known.current && window.scrollY < box.offsetHeight * 0.4 && act(), wait));
      unless(1900, () => moves.tug());
      unless(4300, () => moves.tug());
      // Whoever only looks sees what is inside too.
      unless(7600, () => moves.go(true));
    });
    const begin = (made: Jacket | null) => {
      if (left.signal.aborted) return;
      jacket = made;
      fit();
      setReady(made !== null);
      if (calm) moves.go(true, true);
      else moves.arrive();
      seen.observe(box);
    };
    openingJacket(el, { section: box, leather, title: words, teeth: `${PHOTOS}/zip-teeth.webp`, lining: `${PHOTOS}/lining.webp`, left: left.signal }).then(begin, () => begin(null));
    let size = "";
    const watch = new ResizeObserver(() => {
      const now = `${box.offsetWidth}x${box.offsetHeight}`;
      if (now === size) return;
      const first = size === "";
      size = now;
      if (first) return;
      // Another photo may have come with the new size.
      leather.decode().then(
        () => {
          if (left.signal.aborted) return;
          jacket?.fit();
          fit();
        },
        () => undefined,
      );
    });
    watch.observe(box);
    return () => {
      left.abort();
      timers.forEach(clearTimeout);
      seen.disconnect();
      watch.disconnect();
      moves.free();
      jacket?.free();
      zip.current = null;
    };
  }, []);

  const go = (to: boolean) => {
    known.current = true;
    zip.current?.go(to, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    known.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { x: e.clientX, y: e.clientY, moved: false };
    zip.current?.hold();
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const f = finger.current;
    if (!f) return;
    if (Math.abs(e.clientY - f.y) > 5) f.moved = true;
    const long = e.currentTarget.offsetHeight * 0.8;
    zip.current?.drag(e.clientY - f.y, Math.atan2(f.x - e.clientX, long));
  };
  const up = () => {
    if (!finger.current) return;
    zip.current?.drop();
    // The click that follows a drag is not a tap.
    if (finger.current.moved) setTimeout(() => (finger.current = null), 0);
    else finger.current = null;
  };

  return (
    <section ref={section} data-jacket-zip="" className="jacket-zip relative z-[2] overflow-hidden bg-[#0a2fd6] text-[#f7f9ff]">
      <style href="bk-jacket-zip" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/lining.webp`} wide={`${PHOTOS}/lining-wide.webp`} />
      <div className="jacket-inside absolute inset-x-0 top-[13%] flex h-[62%] flex-col items-center justify-center gap-7 lg:gap-10" onFocusCapture={() => go(true)}>
        <p
          className="max-w-[62vw] text-balance text-center font-bk-display font-black leading-[1.2] [text-shadow:0_2px_18px_rgb(0_20_110/.55)] lg:max-w-[46vw]"
          style={{ fontSize: largestType(inside, { wide: "min(62vw,46rem)", high: "36svh", leading: 1.2, stretch }), direction: rtl ? "rtl" : "ltr" }}
        >
          {inside}
        </p>
        {shop && (
          <StoreLink
            href={shop.href}
            className={cn("inline-flex h-14 items-center gap-2 rounded-full bg-[#f7f9ff] px-7 text-lg font-bold text-[#0a2fd6] lg:h-[4.25rem] lg:px-10 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}
          >
            {shop.label}
            <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
          </StoreLink>
        )}
      </div>
      <div ref={still} className={cn("pointer-events-none absolute inset-0", ready && "invisible")}>
        <ScenePhoto src={`${PHOTOS}/zip.webp`} wide={`${PHOTOS}/zip-wide.webp`} priority className="object-top" />
        <h1 ref={title} aria-label={word} className="absolute inset-x-0 top-[60%] -translate-y-1/2 font-bk-display font-black leading-[1.25] text-[#eef0f6] lg:top-[58%]">
          <Halves text={word} stretch={stretch} high="calc(var(--tall)*.58)" />
        </h1>
      </div>
      <canvas ref={canvas} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 h-full w-full", !ready && "invisible")} />
      {!open && <div aria-hidden="true" onClick={() => go(true)} className="absolute inset-0 cursor-pointer" />}
      <button
        ref={slider}
        type="button"
        aria-expanded={open}
        aria-label={open ? tell(locale, "سد القمصلة", "Close the jacket", "چاکەتەکە دابخە") : tell(locale, "افتح القمصلة", "Open the jacket", "چاکەتەکە بکەرەوە")}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => !finger.current?.moved && go(!open)}
        // Open, it lies where a thumb scrolls: a tap closes it, a swipe goes by.
        className={cn("zip-slider absolute left-1/2 top-0 cursor-grab select-none active:cursor-grabbing", open ? "touch-pan-y" : "touch-none")}
      >
        <Image src={`${PHOTOS}/zip-body.webp`} alt="" width={SLIDER.w} height={SLIDER.body} draggable={false} className="absolute inset-x-0 top-0 w-full" />
        <span ref={tab} className="zip-tab absolute inset-0 block">
          <Image src={`${PHOTOS}/zip-tab.webp`} alt="" width={SLIDER.w} height={SLIDER.tab} draggable={false} className="w-full" />
        </span>
      </button>
    </section>
  );
}
