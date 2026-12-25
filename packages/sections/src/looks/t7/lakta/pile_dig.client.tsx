"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { lineCarriesClips } from "../../../helpers/clip-connection";
import { formatPriceParts } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, spelledRtl, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { bare } from "../bare";
import { tell } from "../tell";
import { heapOf, type Heap } from "./heap";
import { PAPER, PHOTOS, figures } from "./tag";

/** What lies over the find, the lowest first. Middle, width and turn, in
 *  shares of the heap's own measure from the middle of the screen: on a
 *  phone, then on a computer. */
const PIECES: { name: string; w: number; h: number; phone: [number, number, number, number]; wide: [number, number, number, number] }[] = [
  { name: "g-jeans", w: 526, h: 640, phone: [-0.34, 0.5, 0.56, 24], wide: [-0.5, 0.42, 0.5, 30] },
  { name: "g-shirt", w: 510, h: 640, phone: [0.42, 0.66, 0.5, -18], wide: [0.5, 0.46, 0.46, -24] },
  { name: "g-cord", w: 640, h: 569, phone: [0.24, 0.05, 0.66, 14], wide: [0.26, -0.03, 0.58, 16] },
  { name: "g-hoodie", w: 609, h: 640, phone: [-0.25, 0.12, 0.64, -20], wide: [-0.27, 0.02, 0.56, -22] },
  { name: "g-puffer", w: 640, h: 634, phone: [0.02, 0.36, 0.66, 8], wide: [0.03, 0.24, 0.56, 10] },
  { name: "g-scarf", w: 637, h: 640, phone: [0.4, -0.27, 0.42, -12], wide: [0.46, -0.42, 0.4, 18] },
];

const place = ([x, y, w, r]: [number, number, number, number], on: "" | "l") => ({ [`--${on}x`]: x, [`--${on}y`]: y, [`--${on}w`]: w, [`--${on}r`]: r });
const CSS = `
.dig{--mid:50%;--tall:clamp(33rem,calc(100svh - var(--above,2.25rem)),60rem);height:var(--tall);--u:min(100vw,calc(var(--tall)*.56));--word-wide:88vw;--word-high:calc(var(--tall)*.4)}
.dig-piece{--turn:var(--r);--left:var(--x);--down:var(--y);--size:var(--w);width:calc(var(--size)*var(--u));left:calc(var(--mid) + (var(--left) - var(--size)/2)*var(--u));top:calc(50% + var(--down)*var(--u));rotate:calc(var(--turn)*1deg);filter:drop-shadow(.3rem .4rem .35rem rgb(2 30 12/.5))}
.dig-place{left:var(--mid);top:calc(50% + .14*var(--u));width:calc(var(--u)*.84)}
.dig-place[data-framed]{top:calc(50% + .27*var(--u));height:calc(var(--tall)*.45)}
.dig-word{top:2.6rem;height:var(--word-high)}
@media (min-width:1024px){.dig{--tall:clamp(35rem,calc(100svh - var(--above,2.25rem)),62rem);--u:min(48vw,calc(var(--tall)*.86));--word-wide:42vw;--word-high:calc(var(--tall)*.5)}
.dig-rtl{--mid:32%}.dig-ltr{--mid:68%}
.dig-word{top:calc(var(--tall)*.17)}
.dig-piece{--turn:var(--lr);--left:var(--lx);--down:var(--ly);--size:var(--lw)}
.dig-place{top:calc(50% + .02*var(--u));width:calc(var(--u)*.72)}.dig-place[data-framed]{top:51%;height:calc(var(--tall)*.76)}}
.dig-tag{transform-origin:53% 0;transition:opacity .2s}
.dig-tag:not([data-out]){opacity:0;visibility:hidden}
.dig-tag[data-still]{z-index:2;left:calc(var(--mid) - .427*var(--u));top:calc(50% + .07*var(--u))}
.dig-tag[data-still=framed]{left:calc(var(--mid) + .05*var(--u));top:calc(50% - .1*var(--u))}
@media (min-width:1024px){.dig-tag[data-still]{left:calc(var(--mid) - .36*var(--u));top:calc(50% - .04*var(--u))}.dig-tag[data-still=framed]{left:calc(var(--mid) + .11*var(--u));top:calc(50% - .41*var(--u))}}
`;
/** Where a find lies once it is out, on a phone that shows the pictures alone. */
const OUT = { cut: { ...place([0, -0.22, 0.84, -4], ""), ...place([0, -0.29, 0.72, -4], "l"), zIndex: 1 }, framed: { ...place([0, -0.13, 0.6, -4], ""), ...place([0, -0.44, 0.66, -4], "l"), zIndex: 1 } };

export interface Find {
  product: SlimProduct;
  /** Our own example piece, cut out of its photo; a shop's piece lies in the
   *  heap as a photo in a white frame. */
  cut: { src: string; w: number; h: number; pin: string } | null;
}

export function PileDigClient({ word, found: foundWord, finds, cta, locale }: { word: string; found: string; finds: Find[]; cta: { label: string; href: string } | null; locale: LocaleCode }) {
  const [on, setOn] = useState(0);
  const [out, setOut] = useState(false);
  const [ready, setReady] = useState(false);
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const heap = useRef<Heap | null>(null);
  const touched = useRef(false);
  /** When the find came up. */
  const came = useRef(0);
  const rtl = readsRtl(locale);
  const now = finds[on] as Find | undefined;
  const price = formatPriceParts(now?.product.price ?? 0, locale);
  const own = spelledRtl(word);

  const total = useRef(finds.length);
  const comesUp = useCallback(() => {
    came.current = performance.now();
    setOut(true);
  }, []);
  useEffect(() => {
    const [el, box] = [canvas.current, section.current];
    if (!el || !box || total.current === 0) return;
    const left = new AbortController();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const see = new IntersectionObserver(([seen]) => {
      if (!seen.isIntersecting) return;
      see.disconnect();
      if (!lineCarriesClips() && navigator.hardwareConcurrency <= 2) return;
      heapOf(el, { section: box, onFound: comesUp, onBuried: () => setOn((i) => (i + 1) % total.current), left: left.signal }).then(
        (made) => {
          if (left.signal.aborted) return made?.free();
          if (!made) return;
          heap.current = made;
          setReady(true);
          if (calm) return;
          // It shows by itself what a finger can do, and in the end digs it out.
          const alone = (t: number, act: () => void) => setTimeout(() => !touched.current && act(), t);
          timers = [alone(900, made.stir), alone(1900, made.toss), alone(3600, made.stir), ...[6500, 7300, 8100, 8900, 9700].map((t) => alone(t, made.toss))];
        },
        // A picture never came: the page works without it.
        () => undefined,
      );
    });
    see.observe(box);
    const resized = new ResizeObserver(() => heap.current?.fit());
    resized.observe(box);
    return () => {
      left.abort();
      see.disconnect();
      resized.disconnect();
      timers.forEach(clearTimeout);
      heap.current?.free();
      heap.current = null;
    };
  }, [comesUp]);

  // Another piece lies at the bottom now.
  const shown = useRef(0);
  useEffect(() => {
    if (shown.current === on) return;
    shown.current = on;
    void heap.current?.replace();
  }, [on]);

  const spot = (e: PointerEvent<HTMLElement>) => {
    const box = section.current?.getBoundingClientRect();
    return [e.clientX - (box?.left ?? 0), e.clientY - (box?.top ?? 0)] as const;
  };
  const again = () => {
    touched.current = true;
    setOut(false);
    if (heap.current) heap.current.bury();
    else setOn((i) => (i + 1) % finds.length);
  };
  const dig = () => {
    touched.current = true;
    if (heap.current) heap.current.toss();
    else comesUp();
  };
  // Whoever is still tapping "dig" when the find comes up is not asking for
  // its page: the button that took its place waits a moment.
  const tooSoon = (e: MouseEvent) => {
    if (performance.now() - came.current > 700) return;
    e.preventDefault();
    e.stopPropagation();
  };

  const pill = "pointer-events-auto inline-flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-full px-7 text-lg font-bold max-[400px]:px-5 max-[400px]:text-base lg:h-[4.25rem] lg:px-10 lg:text-xl";
  return (
    <section ref={section} data-pile-dig="" className={cn("dig relative overflow-hidden bg-[#0c5a2a]", rtl ? "dig-rtl" : "dig-ltr")}>
      <style href="bk-pile-dig" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/pile.webp`} wide={`${PHOTOS}/pile-wide.webp`} priority />
      <h1
        className={cn("dig-word absolute inset-x-0 flex select-none flex-wrap content-center items-center justify-center gap-x-[.22em] px-[5vw] text-center font-bk-display font-normal leading-[1.1] text-[#f3fff0] drop-shadow-[0_.35rem_.35rem_rgb(2_35_14/.55)] lg:px-[4vw]", rtl ? "lg:left-1/2" : "lg:right-1/2")}
        style={{ fontSize: largestType(bare(word), { wide: "var(--word-wide)", high: "var(--word-high)", leading: 1.1, stretch: own ? (locale === "ku" ? 1 : 0.78) : 0.94 }), direction: own ? "rtl" : "ltr", ["fontSynthesis" as string]: "none" }}
      >
        {word}
      </h1>
      <span data-place="" data-framed={now && !now.cut ? "" : undefined} aria-hidden="true" className="dig-place pointer-events-none absolute" />
      <div aria-hidden="true" className={cn("absolute inset-0 transition-opacity duration-300", ready && "opacity-0")}>
        {now &&
          (now.cut ? (
            <Image
              key={now.product.id}
              data-piece=""
              data-find=""
              data-pin={now.cut.pin}
              src={now.cut.src}
              alt=""
              width={now.cut.w}
              height={now.cut.h}
              sizes="(min-width:1024px) 34vw, 76vw"
              draggable={false}
              className="dig-piece absolute h-auto max-w-none"
              style={(out && !ready ? OUT.cut : { ...place([-0.02, 0.16, 0.76, -6], ""), ...place([0, 0.02, 0.62, -8], "l") }) as CSSProperties}
            />
          ) : (
            <span
              key={now.product.id}
              data-piece=""
              data-find=""
              data-pin="0.88,0.03"
              className="dig-piece absolute block aspect-[3/4] rounded-2xl bg-[#f3fff0] p-[calc(var(--u)*.02)]"
              style={(out && !ready ? OUT.framed : { ...place([0.03, 0.2, 0.56, -9], ""), ...place([0, 0.02, 0.5, -10], "l") }) as CSSProperties}
            >
              <span className="relative block h-full w-full overflow-hidden rounded-xl">{now.product.image && <FillPhoto src={now.product.image} sizes="(min-width:1024px) 30vw, 60vw" />}</span>
            </span>
          ))}
        {finds.length > 0 &&
          PIECES.map((p) => (
            <Image key={p.name} data-piece="" src={`${PHOTOS}/${p.name}.webp`} alt="" width={p.w} height={p.h} sizes="(min-width:1024px) 28vw, 66vw" draggable={false} className="dig-piece absolute h-auto max-w-none" style={{ ...place(p.phone, ""), ...place(p.wide, "l") } as CSSProperties} />
          ))}
      </div>
      <canvas ref={canvas} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 h-full w-full", !ready && "opacity-0")} />
      <div
        aria-hidden="true"
        onPointerDown={(e) => {
          touched.current = true;
          if (heap.current?.press(...spot(e))) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => heap.current?.pull(...spot(e))}
        onPointerUp={() => (heap.current ? heap.current.leave(true) : dig())}
        onPointerCancel={() => heap.current?.leave()}
        className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      />
      {now && (
        <StoreLink
          href={now.product.href}
          data-tag=""
          data-out={out ? "" : undefined}
          data-still={ready ? undefined : now.cut ? "" : "framed"}
          tabIndex={out ? 0 : -1}
          className={cn("dig-tag absolute flex w-[calc(var(--u)*.33)] flex-col items-center bg-contain bg-top bg-no-repeat text-center text-[#17351f] lg:w-[calc(var(--u)*.27)]", ready && "-left-[calc(var(--u)*.175)] top-0 lg:-left-[calc(var(--u)*.143)]")}
          style={{ backgroundImage: `url(${PAPER.src})`, aspectRatio: `${PAPER.w}/${PAPER.h}`, containerType: "inline-size", "--price": figures(`${price.amount}${price.currency}`, 86, 24, locale) } as CSSProperties}
        >
          <span className={cn("mt-[90%] whitespace-nowrap font-bk-display font-normal leading-[1.05] text-bk-primary", spelledRtl(foundWord) && "[direction:rtl]")} style={{ fontSize: `min(34cqw, ${Math.round(190 / foundWord.length)}cqw)` }}>{foundWord}</span>
          <LookPrice product={{ price: now.product.price, compare_at_price: null }} locale={locale} className="mt-[4%] justify-center font-bk-display font-normal leading-tight [font-size:var(--price)]" />
        </StoreLink>
      )}
      <div onClickCapture={out ? tooSoon : undefined} className={cn("pointer-events-none absolute inset-x-0 bottom-7 z-[3] flex items-center justify-center gap-2.5 px-4 lg:bottom-auto lg:top-[72%] lg:gap-4", rtl ? "flex-row-reverse lg:left-1/2" : "lg:right-1/2")}>
        {out && now ? (
          <>
            <StoreLink href={now.product.href} className={cn(pill, "bg-bk-primary text-bk-on-primary", rtl && "flex-row-reverse", PRESSABLE)}>
              {tell(locale, "شوف القطعة", "See the piece", "پارچەکە ببینە")}
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
            </StoreLink>
            {finds.length > 1 && (
              <button type="button" onClick={again} className={cn(pill, "bg-[#f3fff0] text-[#17351f]", PRESSABLE)}>
                {tell(locale, "نبّش بعد", "Dig again", "دیسان بگەڕێ")}
              </button>
            )}
          </>
        ) : (
          <>
            {finds.length > 0 && (
              <button type="button" onClick={dig} className={cn(pill, "bg-bk-primary text-bk-on-primary", PRESSABLE)}>
                {word}
              </button>
            )}
            {cta && (
              <StoreLink href={cta.href} className={cn(pill, "bg-[#f3fff0] text-[#17351f]", PRESSABLE)}>
                {cta.label}
              </StoreLink>
            )}
          </>
        )}
      </div>
    </section>
  );
}
