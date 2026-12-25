"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { formatPieces, formatPriceParts } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { useAddProducts } from "../../t3/use-add";
import { largestType } from "../../t6/type-size";
import { loadPhoto } from "../gl";
import { drawingIn } from "../stage";
import { braidOf, type Braid } from "./braid";

const PHOTOS = "/example-products/looks/t9_khusla";

/** A little is always woven, so three loose locks already say what they are. */
const BEGUN = 0.13;
/** From the tie to the last hair, and where the braid hangs, in css pixels:
 *  down the side of a phone, across a computer. */
const PHONE = { half: 46, tail: 150, side: 0.215 };
const WIDE = { half: 74, tail: 236, side: 0 };

const CSS = `
.braid-tie{animation:braid-tie 460ms cubic-bezier(.2,1.5,.4,1) both}
@keyframes braid-tie{from{opacity:0;scale:1.9}}
.braid-photo{transition:box-shadow 260ms}
@media (prefers-reduced-motion:reduce){.braid-tie{animation:none}}
`;

export function BraidSetClient({ heading, hint, button, places, locale }: { heading: string; hint: string; button: string; places: SlimProduct[][]; locale: LocaleCode }) {
  const [shown, setShown] = useState<readonly number[]>(() => places.map(() => 0));
  const [taken, setTaken] = useState<readonly number[]>([]);
  const [added, setAdded] = useState(false);
  const [tied, setTied] = useState(false);
  const [drawn, setDrawn] = useState(false);
  /** The height a computer's braid lies at. */
  const [level, setLevel] = useState(0);
  const place = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const braid = useRef<Braid | null>(null);
  const woven = useRef(BEGUN);
  const add = useAddProducts();
  const rtl = readsRtl(locale);
  const inPlace = places.map((group, i) => group[shown[i] % group.length]);
  const chosen = inPlace.filter((_, i) => taken.includes(i));
  const total = formatPriceParts(chosen.reduce((sum, p) => sum + p.price, 0), locale);
  const whole = chosen.length === places.length;

  useEffect(() => {
    const host = place.current;
    const across = line.current;
    if (!host || !across) return;
    return drawingIn(
      host,
      async (canvas, { w, h, dpr }) => {
        const hair = await loadPhoto(`${PHOTOS}/hair-straight.webp`);
        const wide = w >= 1024;
        const { half, tail, side } = wide ? WIDE : PHONE;
        const [x, y] = [w * (rtl ? side : 1 - side), across.offsetTop + across.offsetHeight / 2];
        const from = wide ? { x: rtl ? w + 24 : -24, y } : { x, y: -24 };
        const to = wide ? { x: rtl ? 24 : w - 24, y } : { x, y: h - 18 };
        const made = braidOf(canvas, hair, { from, to, half, tie: 1 - tail / Math.hypot(to.x - from.x, to.y - from.y) }, dpr, setTied);
        made?.weave(woven.current);
        setLevel(y);
        return made;
      },
      (made) => {
        braid.current = made;
        setDrawn(made !== null);
      },
    );
  }, [rtl]);

  const weave = (next: readonly number[]) => {
    setTaken(next);
    setAdded(false);
    woven.current = BEGUN + ((1 - BEGUN) * next.length) / places.length;
    braid.current?.weave(woven.current);
  };
  const another = (i: number) => {
    setAdded(false);
    setShown((now) => now.map((at, j) => (j === i ? at + 1 : at)));
  };

  return (
    <section data-braid-set={chosen.length} className="relative select-none overflow-hidden bg-[#c9763a] text-[#2c140a]" style={{ ["--level" as string]: `${level}px` }}>
      <style href="bk-braid-set" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/wall.webp`} wide={`${PHOTOS}/wall-wide.webp`} className={cn(!rtl && "-scale-x-100")} />
      {/* The names stand on the shaded half of the wall. */}
      <div aria-hidden="true" className={cn("absolute inset-y-0 w-3/5 lg:inset-x-0 lg:w-auto", rtl ? "right-0 bg-[linear-gradient(270deg,rgb(255_178_105/.34)_35%,transparent)]" : "left-0 bg-[linear-gradient(90deg,rgb(255_178_105/.34)_35%,transparent)]", "lg:bg-[linear-gradient(rgb(255_178_105/.28),rgb(255_178_105/.28))]")} />
      {/* One long lock, where the three cannot be drawn. */}
      {!drawn && (
        <div aria-hidden="true" className={cn("absolute inset-y-0 w-[5.5rem] overflow-hidden rounded-b-full lg:hidden", rtl ? "left-[calc(21.5%-2.75rem)]" : "right-[calc(21.5%-2.75rem)]")}>
          <FillPhoto src={`${PHOTOS}/hair-straight.webp`} sizes="88px" />
        </div>
      )}
      <div ref={place} aria-hidden="true" className="absolute inset-0" />
      {(tied || (whole && !drawn)) && (
        <Image
          src={`${PHOTOS}/scrunchie.webp`}
          alt=""
          width={560}
          height={384}
          sizes="(min-width:1024px) 190px, 128px"
          draggable={false}
          className={cn(
            "braid-tie absolute bottom-[168px] z-[1] h-auto w-32 translate-y-1/2 drop-shadow-[0_8px_8px_rgb(44_20_10/.4)] lg:bottom-auto lg:top-[var(--level)] lg:w-[11.5rem] lg:-translate-y-1/2 lg:rotate-90",
            rtl ? "left-[21.5%] -translate-x-1/2 lg:left-[260px]" : "right-[21.5%] translate-x-1/2 lg:right-[260px]",
          )}
        />
      )}

      <div className={cn("relative flex min-h-[54rem] flex-col px-4 pb-10 pt-14 lg:min-h-0 lg:px-16 lg:pb-14 lg:pt-14", rtl ? "items-end text-right" : "items-start text-left", "lg:items-center lg:text-center")}>
        <div className="w-[62%] lg:w-full">
          <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display font-black leading-[1.25] [--high:9rem] [--wide:56vw] lg:[--high:8rem] lg:[--wide:60vw]" style={{ fontSize: largestType(heading, { wide: "var(--wide)", high: "var(--high)", leading: 1.25, stretch: 0.95 }) }}>
            {heading}
          </h2>
          {hint && <p data-i18n-field="body_i18n" className="text-xl font-bold leading-snug lg:text-3xl">{hint}</p>}
        </div>
        <div ref={line} aria-hidden="true" className="mt-14 hidden h-[12.5rem] w-full lg:block" />
        <ul className={cn("mt-7 flex w-[68%] flex-col gap-6 lg:-mt-6 lg:grid lg:w-[78%] lg:max-w-[70rem] lg:grid-cols-3 lg:gap-8", rtl && "lg:ml-auto lg:[direction:rtl]")}>
          {inPlace.map((p, i) => {
            const on = taken.includes(i);
            return (
              <li key={i} className="relative">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => weave(on ? taken.filter((x) => x !== i) : [...taken, i])}
                  className={cn("flex w-full items-center gap-3 text-inherit lg:flex-col lg:gap-4", !rtl && "flex-row-reverse", PRESSABLE)}
                >
                  <span className={cn("braid-photo relative block h-[6.5rem] w-[6.5rem] shrink-0 overflow-hidden rounded-full bg-bk-surface-alt shadow-[0_10px_22px_rgb(44_20_10/.42)] lg:h-44 lg:w-44", on && "shadow-[0_0_0_5px_#fff1e0,0_10px_22px_rgb(44_20_10/.42)]")}>
                    {p.image && <FillPhoto key={p.id} src={p.image} sizes="(min-width:1024px) 176px, 104px" />}
                    <span className={cn("absolute inset-0 flex items-center justify-center bg-[rgb(44_20_10/.42)] text-[#fff1e0] transition-opacity duration-200", !on && "opacity-0")}>
                      <MaterialIcon name="check" className="text-5xl lg:text-7xl" />
                    </span>
                  </span>
                  <span className={cn("min-w-0 flex-1 lg:text-center", rtl ? "text-right" : "text-left")}>
                    <span className={cn("line-clamp-3 text-balance text-[1.05rem] font-bold leading-snug lg:line-clamp-2 lg:text-xl", rtl && "[direction:rtl]")}>{p.name}</span>
                    <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className={cn("font-bk-display text-xl font-black leading-snug lg:justify-center lg:text-3xl")} />
                  </span>
                </button>
                {places[i].length > 1 && (
                  <button
                    type="button"
                    onClick={() => another(i)}
                    aria-label={say(locale, "غيرها", "Another one")}
                    className={cn("absolute top-1/2 flex h-11 w-11 -translate-y-[-.6rem] items-center justify-center rounded-full bg-[#fff1e0] shadow-[0_4px_12px_rgb(44_20_10/.35)] lg:top-[7.5rem] lg:h-14 lg:w-14 lg:translate-y-0", rtl ? "left-[4.3rem] lg:left-[calc(50%+3rem)]" : "right-[4.3rem] lg:right-auto lg:left-[calc(50%+3rem)]", PRESSABLE)}
                  >
                    <MaterialIcon name="cached" className="text-2xl lg:text-3xl" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <div className={cn("mt-auto flex w-[62%] flex-col gap-3 pt-8 lg:mt-9 lg:w-auto lg:flex-row lg:items-center lg:gap-10 lg:pt-0", rtl && "lg:flex-row-reverse")}>
          <p aria-live="polite" className={cn("transition-opacity duration-300", chosen.length === 0 && "opacity-0")}>
            <span className="block text-base font-bold">{formatPieces(chosen.length, locale)}</span>
            <span className={cn("flex items-baseline gap-2 font-bk-display text-[2.6rem] font-black leading-none tabular-nums lg:text-[3.6rem]", rtl && "flex-row-reverse")}>
              <bdi>{total.amount}</bdi>
              <span className="font-bk-body text-[.4em] font-bold">{total.currency}</span>
            </span>
          </p>
          {added ? (
            <StoreLink href="/cart" className={cn("flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#fff1e0] px-6 text-lg font-bold lg:min-h-16 lg:px-10 lg:text-xl", PRESSABLE)}>
              {say(locale, "صارن بالسلة، شوفيهن", "In your cart, see it")}
            </StoreLink>
          ) : (
            <button
              type="button"
              inert={chosen.length === 0}
              onClick={() => {
                add(chosen);
                setAdded(true);
              }}
              className={cn("flex min-h-14 items-center justify-center rounded-full bg-[#2c140a] px-6 text-lg font-bold text-[#fff1e0] transition-opacity duration-300 lg:min-h-16 lg:px-10 lg:text-xl", chosen.length === 0 && "opacity-0", PRESSABLE)}
            >
              {button}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
