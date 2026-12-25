"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { holdable } from "../drag";
import { drawingIn, useWide } from "../stage";
import { EnamelStyle } from "./enamel";
import { flameOn, type Flame } from "./flame";

const PHOTOS = "/example-products/looks/t9_jidir";

export interface Mark {
  sum: number;
  products: SlimProduct[];
}

/** The burner's ring of holes on the two photographs, as parts of their width
 *  (`x`, `rx`) and height (`y`, `ry`). */
const RINGS = {
  tall: { x: 0.5, y: 0.6035, rx: 0.12, ry: 0.0222 },
  wide: { x: 0.3155, y: 0.5945, rx: 0.0475, ry: 0.0215 },
};
/** The knob's way: straight up is off, then from the first mark to the last. */
const FIRST = 62;
const LAST = 272;
const END = 284;
const angleOf = (mark: number, marks: number) => (mark < 0 ? 0 : LAST - ((marks - 1 - mark) * (LAST - FIRST)) / Math.max(1, marks - 1));

const CSS = `
.stove{--h:clamp(38rem,calc(100svh - 1rem),54rem);height:var(--h)}
.stove-stage{width:max(100vw,calc(var(--h)/1.5));aspect-ratio:1080/1924}
.stove-iron{left:20.508%;top:57.091%;width:58.724%;aspect-ratio:649/172;background:url(${PHOTOS}/iron.webp) 50%/100% 100% no-repeat}
.stove-knob{left:50%;top:85%;width:clamp(8.25rem,36vw,9.75rem)}
.stove-turn{transition:transform 300ms cubic-bezier(.2,1.5,.4,1)}
.stove-turn[data-held=true]{transition:none}
.stove-nudge{animation:stove-nudge 1.5s ease-in-out .6s 3}
@keyframes stove-nudge{0%,55%,100%{rotate:0deg}22%{rotate:17deg}38%{rotate:-4deg}}
.stove-in{animation:stove-in 380ms cubic-bezier(.2,.8,.3,1) both}
@keyframes stove-in{from{opacity:0;transform:translateY(12px)}}
@media (min-width:1024px){
.stove{--h:clamp(38rem,calc(100svh - 1rem),60rem)}
.stove-stage{width:max(100vw,calc(var(--h)*1.781));aspect-ratio:2000/1123}
.stove-iron{left:19.737%;top:54.948%;width:23.392%;aspect-ratio:396/100;background-image:url(${PHOTOS}/iron-wide.webp)}
.stove-knob{left:31.4%;top:85.5%;width:11rem}
}
@media (prefers-reduced-motion:reduce){.stove-turn{transition:none}.stove-nudge,.stove-in{animation:none}}
`;

export function StoveKnobClient({ heading, hint, marks, locale }: { heading: string; hint: string; marks: Mark[]; locale: LocaleCode }) {
  const [at, setAt] = useState(-1);
  const wide = useWide();
  const place = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const face = useRef<HTMLSpanElement>(null);
  const fire = useRef<Flame | null>(null);
  /** How far the gas is open, for a fire that is drawn anew. */
  const gas = useRef(0);
  const turnedAt = useRef(0);
  const set = useRef<(mark: number) => void>(() => undefined);
  const rtl = readsRtl(locale);
  const now = at < 0 ? null : marks[at];
  const count = marks.length;

  useEffect(() => {
    const button = knob.current;
    const dial = face.current;
    if (!button || !dial) return;
    let angle = 0;
    let last = 0;
    const turn = (to: number, held: boolean) => {
      angle = to;
      dial.dataset.held = String(held);
      dial.style.transform = `rotate(${to}deg)`;
      gas.current = to < FIRST * 0.45 ? 0 : 0.16 + 0.84 * Math.max(0, Math.min(1, (to - FIRST) / (LAST - FIRST)));
      fire.current?.heat(gas.current);
      let near = -1;
      for (let i = 0; i < count; i++) if (to > (angleOf(i - 1, count) + angleOf(i, count)) / 2) near = i;
      setAt((was) => {
        if (was !== near) navigator.vibrate?.(8);
        return near;
      });
      return near;
    };
    const direction = (x: number, y: number) => {
      const box = button.getBoundingClientRect();
      return (Math.atan2(y - box.top - box.height / 2, x - box.left - box.width / 2) * 180) / Math.PI;
    };
    set.current = (i) => turn(angleOf(i, count), false);
    return holdable(button, "any", {
      take: (x, y) => {
        last = direction(x, y);
        return true;
      },
      move: (x, y) => {
        const to = direction(x, y);
        const by = ((to - last + 540) % 360) - 180;
        last = to;
        if (Math.abs(by) < 0.01) return;
        turnedAt.current = performance.now();
        turn(Math.max(0, Math.min(END, angle + by)), true);
      },
      // It comes to rest on the nearest mark.
      drop: () => {
        turn(angleOf(turn(angle, false), count), false);
      },
    });
  }, [count]);

  useEffect(() => {
    const host = place.current;
    if (!host) return;
    const ring = RINGS[wide ? "wide" : "tall"];
    return drawingIn(
      host,
      async (canvas, { w, h, dpr }) => flameOn(canvas, { x: ring.x * w, y: ring.y * h, rx: ring.rx * w, ry: ring.ry * h }, dpr),
      (made) => {
        fire.current = made;
        made?.heat(gas.current);
      },
    );
  }, [wide]);

  /** A tap takes it to the next mark, and from the last one back to off. */
  const next = () => {
    // A mouse that has just turned it lets go with a click as well.
    if (performance.now() - turnedAt.current < 80) return;
    set.current(at + 1 >= count ? -1 : at + 1);
  };

  const spoken = now ? `${say(locale, "لحد", "Up to")} ${formatPriceParts(now.sum, locale).amount}` : hint;
  return (
    <section data-stove={at} className="stove relative select-none overflow-hidden bg-[#0a36a6] text-[#f4f7ff]">
      <EnamelStyle />
      <style href="bk-stove-knob" precedence="bk-sections">{CSS}</style>
      <div className="stove-stage absolute bottom-0 left-1/2 -translate-x-1/2">
        <ScenePhoto src={`${PHOTOS}/stove.webp`} wide={`${PHOTOS}/stove-wide.webp`} />
        <div ref={place} aria-hidden="true" className="pointer-events-none absolute inset-0" />
        <span aria-hidden="true" className="stove-iron pointer-events-none absolute" />
        <div className="stove-knob absolute aspect-square -translate-x-1/2 -translate-y-1/2">
          {marks.map((m, i) => (
            <span key={m.sum} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${angleOf(i, count)}deg)` }}>
              <span
                className={cn("absolute left-1/2 top-[-15%] block aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f4f7ff] transition-opacity duration-200", i > at && "opacity-35")}
                style={{ width: `${5 + (5 * (i + 1)) / count}%` }}
              />
            </span>
          ))}
          <button
            ref={knob}
            type="button"
            aria-label={`${heading} ${spoken}`}
            onClick={next}
            className={cn("absolute inset-0 cursor-grab touch-none rounded-full drop-shadow-[0_14px_16px_rgb(0_4_40/.6)] active:cursor-grabbing", at < 0 && "stove-nudge")}
          >
            <span ref={face} className="stove-turn absolute inset-0 block">
              <FillPhoto src={`${PHOTOS}/knob.webp`} sizes="176px" />
            </span>
          </button>
        </div>
      </div>

      <div className={cn("pointer-events-none absolute inset-x-0 top-0 px-4 pt-12 text-center lg:inset-x-auto lg:right-[4.5vw] lg:w-[46vw] lg:px-0 lg:pt-[5.5svh]", rtl ? "lg:text-right" : "lg:text-left")}>
        {now ? (
          <div className={cn("flex flex-col items-center gap-4 lg:gap-8", rtl ? "lg:items-end" : "lg:items-start")}>
            <p aria-live="polite" className={cn("enamel enamel-white flex items-baseline gap-2.5 px-6 py-1.5 font-bk-display font-extrabold lg:gap-4 lg:px-10 lg:py-3", rtl && "flex-row-reverse")}>
              <span className="text-xl lg:text-4xl">{say(locale, "لحد", "Up to")}</span>
              <bdi className="text-[2.9rem] leading-[1.25] tabular-nums lg:text-[5.5rem] lg:leading-[1.2]">{formatPriceParts(now.sum, locale).amount}</bdi>
              <span className="text-xl lg:text-4xl">{formatPriceParts(now.sum, locale).currency}</span>
            </p>
            <ul key={at} className={cn("flex w-full justify-center gap-3 lg:gap-7", rtl ? "flex-row-reverse lg:justify-start" : "lg:justify-start")}>
              {now.products.map((p, i) => (
                <li key={p.id} className="stove-in min-w-0 max-w-[8rem] flex-1 lg:max-w-[13.5rem]" style={{ animationDelay: `${i * 60}ms` }}>
                  <StoreLink href={p.href} className={cn("pointer-events-auto flex flex-col text-center", PRESSABLE)}>
                    <span className="relative block aspect-square overflow-hidden rounded-[.9rem] bg-[#d2defa] shadow-[0_10px_24px_rgb(0_6_50/.45)]">
                      {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 216px, 30vw" />}
                    </span>
                    <span className={cn("mt-2 line-clamp-1 text-[.95rem] font-semibold leading-snug lg:mt-3 lg:text-xl", rtl && "[direction:rtl]")}>{p.name}</span>
                    <LookPrice product={{ price: p.price, compare_at_price: null }} locale={locale} className="justify-center font-bk-display text-lg font-extrabold leading-snug lg:text-3xl" />
                  </StoreLink>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="stove-in">
            <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display font-extrabold leading-[1.25] [--high:27svh] [--wide:86vw] lg:[--high:34svh] lg:[--wide:45vw]" style={{ fontSize: largestType(heading, { wide: "var(--wide)", high: "var(--high)", leading: 1.25, stretch: 1.04 }) }}>
              {heading}
            </h2>
            {hint && <p data-i18n-field="body_i18n" className="mt-1 text-xl font-bold lg:mt-3 lg:text-4xl">{hint}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
