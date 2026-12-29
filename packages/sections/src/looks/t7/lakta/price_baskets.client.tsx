"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { piecesLabel } from "../../../helpers/menu-strings";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, ScenePhoto, spelledRtl, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { bare } from "../bare";
import { tell } from "../tell";
import { HANDFUL, handful } from "./amounts";
import { PAPER, PHOTOS } from "./tag";

export interface Basket {
  dinars: number;
  /** Null when only part of the shop's products is known here. */
  count: number | null;
  /** The dearest first. */
  pieces: SlimProduct[];
}

/** Where the tags hang on the basket's rim, in shares of its width and height. */
const RIM: Record<number, [number, number][]> = {
  1: [[0.5, 0.45]],
  2: [[0.31, 0.43], [0.69, 0.43]],
  3: [[0.2, 0.41], [0.5, 0.455], [0.8, 0.4]],
};
/** How the pieces stand in it: across, up, and turned. The first of three,
 *  the one nearest to all the money, stands in front. */
const FAN: Record<number, [number, number, number][]> = {
  1: [[0, 0.03, -3]],
  2: [[-0.18, 0, -7], [0.18, 0.02, 6]],
  3: [[0, 0.07, -2], [-0.255, -0.05, -8], [0.255, -0.03, 7]],
};

const CSS = `
.bask{--b:min(92vw,25rem);--word-wide:88vw;--word-high:8.5rem;height:max(47rem,min(100svh,54rem))}
.bask-in{width:var(--b);aspect-ratio:880/835;left:calc(50% - var(--b)/2);bottom:7.25rem;translate:calc(var(--pull,0)*1px) 0;rotate:calc(var(--pull,0)*.05deg);transform-origin:50% 100%}
.bask-in:not([data-held]){transition:translate .5s cubic-bezier(.3,2.4,.5,1),rotate .5s cubic-bezier(.3,2.4,.5,1)}
.bask-card{width:calc(var(--b)*.35);left:calc(50% + var(--b)*(var(--x) - .175));bottom:calc(var(--b)*(.7 + var(--y)));rotate:calc(var(--r)*1deg);transform-origin:50% 120%}
.bask-tag{width:calc(var(--b)*.23);transform-origin:50% 4%;rotate:var(--lean)}
@keyframes bask-shake{0%,100%{transform:none}18%{transform:translate(-3.5%,-1.5%) rotate(-3.5deg)}38%{transform:translate(3.5%,0) rotate(3.5deg)}58%{transform:translate(-2.5%,-1%) rotate(-2.2deg)}78%{transform:translate(1.2%,0) rotate(1.2deg)}}
@keyframes bask-out{0%{transform:translateY(85%) scale(.55);opacity:0}12%{opacity:1}55%{transform:translateY(-16%) scale(1.03)}78%{transform:translateY(3%) scale(1)}100%{transform:none}}
@keyframes bask-back{to{transform:translateY(85%) scale(.6);opacity:0}}
@keyframes bask-swing{0%{rotate:var(--lean)}20%{rotate:16deg}45%{rotate:-13deg}70%{rotate:7deg}88%{rotate:-4deg}100%{rotate:var(--lean)}}
.bask-card[data-back]{animation:bask-back .22s ease-in both}
@media (prefers-reduced-motion:no-preference){.bask-shaking{animation:bask-shake .62s ease-in-out}.bask-card:not([data-back]){animation:bask-out .75s cubic-bezier(.3,.7,.4,1) backwards;animation-delay:calc(.16s + var(--n)*.09s)}.bask-tag[data-on]{animation:bask-swing 1.3s ease-in-out}}
@media (min-width:1024px){.bask{--tall:max(42rem,min(100svh,58rem));--b:min(40vw,calc(var(--tall)*.63));--word-wide:42vw;--word-high:calc(var(--tall)*.44);height:var(--tall)}
.bask-in{bottom:3.5rem}.bask-rtl .bask-in{left:calc(28% - var(--b)/2)}.bask-ltr .bask-in{left:calc(72% - var(--b)/2)}
.bask-card{width:calc(var(--b)*.36)}}
`;

/** «25 ألف», the way money is said here; what is no round thousand is
 *  written out. */
function spoken(dinars: number, locale: LocaleCode): [big: string, small: string] {
  if (dinars % 1000 !== 0) {
    const p = formatPriceParts(dinars, locale);
    return [p.amount, p.currency];
  }
  return [String(dinars / 1000), tell(locale, "ألف", "thousand", "هەزار")];
}

interface Thrown {
  basket: number;
  shake: number;
}

export function PriceBasketsClient({ heading, baskets, locale }: { heading: string; baskets: Basket[]; locale: LocaleCode }) {
  // Nothing is out until the basket comes into the window.
  const [now, setNow] = useState<Thrown | null>(null);
  const [before, setBefore] = useState<Thrown | null>(null);
  const section = useRef<HTMLElement>(null);
  const held = useRef<{ id: number; x: number; at: number; way: number; turns: number; moved: boolean } | null>(null);
  const rtl = readsRtl(locale);
  const own = spelledRtl(heading);

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const see = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting) return;
        see.disconnect();
        setNow((n) => n ?? { basket: Math.min(1, baskets.length - 1), shake: 0 });
      },
      { threshold: 0.45 },
    );
    see.observe(el);
    return () => see.disconnect();
  }, [baskets.length]);

  const throwUp = (next: Thrown) => {
    setBefore(now);
    setNow(next);
  };
  const shown = now?.basket ?? Math.min(1, baskets.length - 1);
  const basket = baskets[shown];
  const more = basket.pieces.length > HANDFUL;
  const shake = () => now && more && throwUp({ ...now, shake: now.shake + 1 });

  // A finger can shake it too: two turns of the way it moves are a shake.
  const pull = (e: PointerEvent<HTMLElement>, by: number) => e.currentTarget.style.setProperty("--pull", String(by));
  const take = (e: PointerEvent<HTMLElement>) => {
    held.current = { id: e.pointerId, x: e.clientX, at: e.clientX, way: 0, turns: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.dataset.held = "";
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const h = held.current;
    if (!h) return;
    const by = e.clientX - h.x;
    pull(e, Math.sign(by) * Math.min(60, Math.abs(by) * 0.6));
    const step = e.clientX - h.at;
    if (Math.abs(step) < 12) return;
    h.moved = true;
    h.at = e.clientX;
    if (h.way !== 0 && Math.sign(step) !== h.way) h.turns += 1;
    h.way = Math.sign(step);
    if (h.turns >= 2) {
      h.turns = 0;
      shake();
    }
  };
  const leave = (e: PointerEvent<HTMLElement>) => {
    const h = held.current;
    held.current = null;
    delete e.currentTarget.dataset.held;
    pull(e, 0);
    if (h && !h.moved && e.type === "pointerup") shake();
  };

  const cards = (t: Thrown, back: boolean) => {
    const pieces = handful(baskets[t.basket].pieces, t.shake);
    return pieces.map((p, i) => {
      const [x, y, r] = FAN[pieces.length][i];
      return (
        <StoreLink
          key={`${t.basket}-${t.shake}-${p.id}`}
          href={p.href}
          aria-label={`${p.name}, ${formatPriceParts(p.price, locale).amount}`}
          aria-hidden={back || undefined}
          tabIndex={back ? -1 : undefined}
          data-back={back ? "" : undefined}
          draggable={false}
          className={cn("bask-card absolute block rounded-[calc(var(--b)*.035)] bg-[#f6fff3] p-[calc(var(--b)*.014)] text-center text-[#17351f] shadow-[0_1rem_1.6rem_rgb(0_40_16/.42)]", back && "pointer-events-none")}
          style={{ "--x": x, "--y": y, "--r": r, "--n": i, zIndex: i === 0 ? 1 : 0 } as CSSProperties}
        >
          <bdi className="block py-[.12em] font-bk-display text-[calc(var(--b)*.078)] font-normal leading-none tabular-nums">{formatPriceParts(p.price, locale).amount}</bdi>
          <span className="relative block aspect-[3/4] overflow-hidden rounded-[calc(var(--b)*.024)] bg-bk-surface-alt">{p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 16vw, 34vw" />}</span>
        </StoreLink>
      );
    });
  };

  const [big, small] = spoken(basket.dinars, locale);
  return (
    <section ref={section} data-price-baskets="" className={cn("bask relative overflow-hidden bg-[#0d7a3a] text-[#f3fff0]", rtl ? "bask-rtl" : "bask-ltr")}>
      <style href="bk-price-baskets" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/room.webp`} wide={`${PHOTOS}/room-wide.webp`} />
      <h2
        className={cn("absolute inset-x-0 top-6 flex h-[var(--word-high)] flex-col justify-center px-[6vw] text-center font-bk-display font-normal leading-[1.1] drop-shadow-[0_.25rem_.3rem_rgb(0_50_18/.4)] lg:top-[11%] lg:px-0", rtl ? "lg:left-[54%] lg:right-[4%]" : "lg:left-[4%] lg:right-[54%]")}
        style={{ fontSize: largestType(bare(heading), { wide: "var(--word-wide)", high: "var(--word-high)", leading: 1.1, stretch: own ? (locale === "ku" ? 1 : 0.78) : 0.94 }), direction: own ? "rtl" : "ltr" }}
      >
        {heading}
      </h2>
      <div
        className="bask-in absolute cursor-grab touch-pan-y select-none active:cursor-grabbing"
        onPointerDown={(e) => !(e.target as HTMLElement).closest("a,button") && take(e)}
        onPointerMove={move}
        onPointerUp={leave}
        onPointerCancel={leave}
      >
        <span aria-hidden="true" className="absolute -bottom-[3%] left-[4%] h-[14%] w-[104%] rounded-[50%] bg-[radial-gradient(closest-side,rgb(0_40_14/.62),transparent)]" />
        <div key={now ? `${now.basket}-${now.shake}` : "still"} className={cn("absolute inset-0", now && "bask-shaking")}>
          {before && cards(before, true)}
          {now && cards(now, false)}
          <Image src={`${PHOTOS}/basket.webp`} alt="" width={880} height={835} sizes="(min-width:1024px) 42vw, 92vw" draggable={false} className="pointer-events-none absolute inset-0 z-[2] h-full w-full" />
        </div>
        {baskets.map((b, i) => {
          const [x, y] = RIM[baskets.length][i];
          const on = i === shown;
          const [n, unit] = spoken(b.dinars, locale);
          return (
            <button
              key={b.dinars}
              type="button"
              aria-pressed={on}
              aria-label={`${tell(locale, "لحد", "Up to", "تا")} ${n} ${unit}`}
              data-on={on ? "" : undefined}
              onClick={() => throwUp({ basket: i, shake: on && now ? now.shake + 1 : 0 })}
              className={cn("bask-tag absolute z-[3] flex flex-col items-center bg-contain bg-no-repeat text-center drop-shadow-[0_.3rem_.3rem_rgb(0_40_16/.45)] [container-type:inline-size]", on ? "text-[#fffafc]" : "text-[#17351f]")}
              style={{ left: `calc(${x * 100}% - var(--b)*.115)`, top: `${y * 100}%`, aspectRatio: `${PAPER.w}/${PAPER.h}`, backgroundImage: `url(${on ? PAPER.pink : PAPER.src})`, "--lean": `${[-3, 2, 4][i]}deg` } as CSSProperties}
            >
              <bdi className="mt-[84%] font-bk-display font-normal leading-[.95] tabular-nums" style={{ fontSize: `min(56cqw, ${Math.round(172 / n.length)}cqw)` }}>{n}</bdi>
              <span className={cn("font-bk-display text-[25cqw] font-normal leading-[1.05]", unit.length > 5 && "text-[18cqw]")}>{unit}</span>
            </button>
          );
        })}
      </div>
      <div className={cn("absolute inset-x-0 bottom-5 flex items-center justify-center gap-3 px-4 lg:bottom-auto lg:top-[59%] lg:gap-6", rtl ? "flex-row-reverse lg:left-[54%] lg:right-[4%]" : "lg:left-[4%] lg:right-[54%]")}>
        {basket.count !== null && (
          <p aria-live="polite" className={cn("text-lg font-semibold leading-tight lg:text-2xl", rtl && "[direction:rtl]")}>
            {tell(locale, "لحد", "Up to", "تا")} <bdi>{big} {small}</bdi>: {piecesLabel(basket.count, locale)}
          </p>
        )}
        {more && (
          <button type="button" onClick={shake} className={cn("inline-flex h-14 shrink-0 items-center rounded-full bg-bk-primary px-7 text-lg font-bold text-bk-on-primary lg:h-[4.25rem] lg:px-10 lg:text-xl", PRESSABLE)}>
            {tell(locale, "هز السلّة", "Shake it", "بیلەقێنە")}
          </button>
        )}
      </div>
    </section>
  );
}
