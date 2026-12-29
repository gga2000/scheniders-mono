"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { emWidth } from "../../t3/mist/letters";
import { say } from "../../t3/shared";
import { holdable } from "../drag";
import { loadPhoto } from "../gl";
import { drawingIn, titleFont, type Size } from "../stage";
import { lipstickWall, type Wall, type WallPlan } from "./lipstick";
import { CREAM, PHOTOS, type ShadeChoice } from "./shades";
import { Smear } from "./smear";

/** Where the word goes and where the lipstick waits, in parts of the wall. */
const PLACES = {
  phone: { word: { x: 0.06, y: 0.125, w: 0.88, h: 0.27 }, half: 0.088, rest: { x: 0.44, y: 0.47 } },
  computer: { word: { x: 0.4, y: 0.17, w: 0.54, h: 0.44 }, half: 0.04, rest: { x: 0.13, y: 0.25 } },
} as const;

function planOf({ w, h }: Size): WallPlan {
  const { word, half, rest } = w < 1024 ? PLACES.phone : PLACES.computer;
  return { word: { x: word.x * w, y: word.y * h, w: word.w * w, h: word.h * h }, half: half * w, rest: { x: rest.x * w, y: rest.y * h } };
}

/** The waiting lipstick as a photo, 1133 by 1500, the size and place the
 *  canvas draws it at: its width in window widths. */
const STILL = { phone: 90.5, computer: 41.1 } as const;
const box = (p: { x: number; y: number; w: number; h: number }) => `left:${p.x * 100}%;top:${p.y * 100}%;width:${p.w * 100}%;height:${p.h * 100}%`;
const still = (rest: { x: number; y: number }, wide: number) => `left:${(rest.x * 100 - wide * 0.075).toFixed(2)}%;top:calc(${rest.y * 100}% - ${(wide * 1.324 * 0.046).toFixed(2)}vw);width:${wide}vw`;
const CSS = `
.lipstick-word{${box(PLACES.phone.word)}}
.lipstick-still{${still(PLACES.phone.rest, STILL.phone)};rotate:2.9deg;transform-origin:7.5% 4.6%}
@media (min-width:1024px){.lipstick-word{${box(PLACES.computer.word)}}.lipstick-still{${still(PLACES.computer.rest, STILL.computer)}}}
`;

export function LipstickWallClient({
  word,
  line,
  shades,
  shop,
  locale,
}: {
  word: string;
  line: string;
  shades: ShadeChoice[];
  shop: { label: string; href: string } | null;
  locale: LocaleCode;
}) {
  const [at, setAt] = useState(0);
  const [painted, setPainted] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const wall = useRef<Wall | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const shade = shades[at] ?? shades[0];
  const worn = useRef(shade);
  const rtl = readsRtl(locale);

  useEffect(() => {
    const host = place.current;
    const whole = stage.current;
    const stick = handle.current;
    if (!host || !whole || !stick) return;
    let hold = { x: 0, y: 0 };
    let size: Size = { w: 1, h: 1, dpr: 1 };
    const stop = drawingIn(
      host,
      async (canvas, now) => {
        const [photo, plaster] = await Promise.all([loadPhoto(`${PHOTOS}/stick.webp`), loadPhoto(`${PHOTOS}/plaster.webp`), titleFont(host, word, 400)]);
        const plan = planOf(now);
        size = now;
        return lipstickWall({ canvas, stick: photo, plaster }, plan, word, worn.current, { rtl: /\p{Script=Arabic}/u.test(word), dpr: now.dpr });
      },
      (made) => {
        wall.current = made;
        setPainted(made !== null);
        setDrawn(false);
      },
    );
    const inside = (x: number, y: number) => {
      const box = host.getBoundingClientRect();
      return { x: x - box.left, y: y - box.top };
    };
    const draw = (by: (x: number, y: number) => { x: number; y: number }) => ({
      take: (x: number, y: number) => {
        if (!wall.current) return false;
        hold = by(x, y);
        const p = inside(x, y);
        wall.current.down(p.x + hold.x, p.y + hold.y);
        setDrawn(true);
        return true;
      },
      move: (x: number, y: number) => {
        const p = inside(x, y);
        wall.current?.move(p.x + hold.x, p.y + hold.y);
      },
      drop: () => wall.current?.up(),
    });
    // Held by its own body where it waits; anywhere else it comes to the
    // finger, which then has it by the gold ring and never covers the stroke.
    const off = [
      holdable(stick, "any", draw((x, y) => {
        const p = inside(x, y);
        const { rest } = planOf(size);
        return { x: rest.x - p.x, y: rest.y - p.y };
      })),
      holdable(whole, "across", draw(() => ({ x: -0.09 * Math.min(size.w, 640), y: -0.16 * Math.min(size.w, 640) }))),
    ];
    return () => {
      stop();
      off.forEach((one) => one());
    };
  }, [word]);

  const wear = (i: number) => {
    const next = shades[i];
    if (!next) return;
    setAt(i);
    worn.current = next;
    wall.current?.wear(next);
  };

  return (
    <section
      data-lipstick-wall=""
      className="relative h-[clamp(33rem,calc(100svh-2.25rem),52rem)] select-none overflow-hidden transition-colors duration-700 lg:h-[clamp(36rem,calc(100svh-2.25rem),62rem)]"
      style={{ backgroundColor: shade.wall, color: CREAM }}
    >
      <style href="bk-lipstick-wall" precedence="bk-sections">{CSS}</style>
      <div ref={stage} className="absolute inset-0">
        {/* The word itself, and the lipstick as a photo, until it writes. */}
        <h1
          className={cn("lipstick-word absolute flex items-center justify-center whitespace-nowrap font-bk-display font-bold leading-none [container-type:size] transition-opacity duration-300", painted && "opacity-0")}
          style={{ color: shade.ink }}
        >
          <span style={{ fontSize: `min(${(80 / emWidth(word)).toFixed(1)}cqw,62cqh)` }}>{word}</span>
        </h1>
        {!painted && (
          <Image src={`${PHOTOS}/stick.webp`} alt="" width={1133} height={1500} sizes="(min-width:1024px) 41vw, 91vw" loading="eager" draggable={false} className="lipstick-still pointer-events-none absolute h-auto max-w-none" />
        )}
        <div ref={place} aria-hidden="true" className="absolute inset-0 font-bk-display" />
        <div ref={handle} aria-hidden="true" className="absolute bottom-0 left-[44%] right-0 top-[44%] cursor-grab active:cursor-grabbing lg:left-[12%] lg:right-auto lg:top-[22%] lg:w-[18%]" />
      </div>

      {/* The corner that the lipstick leaves free. */}
      <div className={cn("pointer-events-none absolute bottom-6 left-5 flex flex-col items-start gap-4 lg:bottom-[8%] lg:left-auto lg:right-[6%] lg:items-end lg:gap-10 [&>*]:pointer-events-auto", rtl ? "lg:flex-row-reverse" : "lg:flex-row")}>
        <div className={cn("-mx-1 flex items-end lg:order-1", rtl && "flex-row-reverse")}>
          {shades.map((s, i) => (
            <button
              key={`${s.label}-${s.wall}`}
              type="button"
              onClick={() => wear(i)}
              aria-pressed={i === at}
              aria-label={s.label}
              className={cn("flex h-[7.25rem] w-[2.1rem] flex-col items-center justify-end lg:h-40 lg:w-14", PRESSABLE)}
            >
              <Smear colour={s.ink} className={cn("w-[1.4rem] drop-shadow-[0_2px_3px_rgb(0_0_0/.25)] transition-transform duration-300 lg:w-[2.1rem]", i === at && "-translate-y-2.5")} />
              <span className={cn("h-1.5 w-1.5 rounded-full bg-current transition-opacity duration-300", i !== at && "opacity-0")} />
            </button>
          ))}
        </div>
        <div className={cn("flex flex-col gap-4 lg:w-72 lg:gap-5", rtl ? "text-right lg:items-end" : "text-left", "items-start")}>
          <div className="text-base font-semibold leading-snug lg:text-xl">
            <p aria-live="polite" className="font-bk-display text-2xl font-bold leading-normal lg:text-4xl lg:leading-normal">{shade.label}</p>
            {/* The hint has done its work once she has drawn: its place is
                then the way back to a clean wall. */}
            {drawn && painted ? (
              <button
                type="button"
                onClick={() => {
                  wall.current?.again();
                  setDrawn(false);
                }}
                className={cn("-my-2 inline-flex items-center gap-1.5 py-2", rtl && "flex-row-reverse", PRESSABLE)}
              >
                <MaterialIcon name="undo" className="text-xl" />
                {say(locale, "امسحي الحايط", "Wipe the wall")}
              </button>
            ) : (
              line && <p data-i18n-field="body_i18n">{line}</p>
            )}
          </div>
          {shop && (
            <StoreLink href={shop.href} className={cn("inline-flex min-h-14 items-center gap-2.5 rounded-full bg-[#fff1ea] px-7 text-lg font-bold text-[#3a0610] shadow-[0_10px_24px_rgb(60_0_10/.3)] lg:min-h-16 lg:px-10 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}>
              {shop.label}
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}
