"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Image from "next/image";
import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { ScenePhoto } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { bare } from "../bare";
import { tell } from "../tell";
import { hemMask } from "./hem";
import { SHORTEST, TALLEST, TO_FLOOR, lengthsFor, placeOf, within, type Place } from "./reach";
import { CHERRY, PHOTOS } from "./room";

const ENDS_AT: Record<Place, I18nString> = {
  above: { ar: "فوگ الركبة", en: "above the knee", ku: "سەرووی ئەژنۆ" },
  knee: { ar: "للركبة", en: "to the knee", ku: "تا ئەژنۆ" },
  calf: { ar: "لنص الساق", en: "to mid calf", ku: "تا ناوەڕاستی لاق" },
  ankle: { ar: "للكاحل", en: "to the ankle", ku: "تا گوێزینگ" },
  floor: { ar: "للگاع", en: "to the floor", ku: "تا زەوی" },
  drags: { ar: "يسحب عالگاع", en: "sweeps the floor", ku: "لەسەر زەوی ڕادەکشێت" },
};

/** How wide the skirt is at a part of its length, against its width at the
 *  very bottom: read off the photo, below the cuffs. */
const spread = (at: number) => 0.62 + 0.38 * Math.min(1, Math.max(0, (at - 0.4) / 0.6));

// `--k` is the length shown, 1 being the whole photo. The dress, the number
// beside its hem and the handle all hang from it. The number keeps to the
// strip between the dress and the words, and stops over the buttons under it.
// The room photo ends in a hem of its own.
const CSS = `
@property --k{syntax:"<number>";inherits:true;initial-value:.9}
.hem-length{--tall:clamp(37rem,calc(100svh - 4rem),50rem);--full:calc(var(--tall)*.6);--ground:max(calc(var(--tall)*.19),8rem);--axis:28%;--word-wide:calc(54vw - 1.25rem);--word-high:9.5rem;height:var(--tall);color:${CHERRY}}
.hem-length:not([data-held]){transition:--k .62s cubic-bezier(.3,1.5,.5,1)}
.hem-room{${hemMask("6.5rem", "1.5rem")}}
.hem-stand{position:absolute;left:var(--axis);bottom:var(--ground);height:var(--full);width:calc(var(--full)*.4235);transform:translateX(-50%)}
.hem-dress{filter:drop-shadow(calc(var(--full)*.09) calc(var(--full)*.02) 16px rgb(128 42 14 / .42))}
.hem-dress img{position:absolute;inset:0;width:100%;height:100%}
.hem-skirt{clip-path:inset(-2% -2% calc(101.8% - min(1,var(--k))*100%) -2%);transform:scaleY(max(1,var(--k)));transform-origin:50% 0}
.hem-edge{-webkit-mask:linear-gradient(transparent 93%,#000 98%);mask:linear-gradient(transparent 93%,#000 98%);transform:translateY(calc((var(--k) - 1)*100%)) scaleX(var(--narrow))}
.hem-shoes{position:absolute;left:50%;bottom:-1.6%;width:64%;transform:translateX(-50%)}
.hem-at{position:absolute;top:calc(var(--k)*100%)}
.hem-cm{top:min(calc(var(--k)*100%),calc(100% - 3rem));left:111%;width:max-content;max-width:calc(72vw - var(--full)*.258 - .5rem);font-size:4.7rem}
.hem-cm>:last-child{font-size:1.3rem}
.hem-title{position:absolute;top:2.1rem;right:1.25rem;width:var(--word-wide)}
.hem-ask{position:absolute;inset-inline:1rem;bottom:2.4rem}
@media (min-width:1024px){.hem-length{--tall:clamp(40rem,calc(100svh - 5rem),58rem);--full:calc(var(--tall)*.74);--ground:calc(var(--tall)*.12);--axis:32%;--word-wide:44vw;--word-high:calc(var(--tall)*.21)}
.hem-ltr{--word-wide:max(27vw,21.5rem);--word-high:calc(var(--tall)*.42)}
.hem-cm{top:min(calc(var(--k)*100%),calc(100% - var(--tall)*.045 - 2.6rem));max-width:calc(68vw - var(--full)*.258 - 27rem);font-size:calc(var(--tall)*.25)}
.hem-cm>:last-child{font-size:calc(var(--tall)*.06)}
.hem-side{position:absolute;top:5rem;right:4rem}
.hem-title,.hem-ask{position:static}}
@media (prefers-reduced-motion:reduce){.hem-length:not([data-held]){transition:none}}
`;

export function HemLengthClient({
  heading,
  heightLabel,
  height: startHeight,
  length: startLength,
  ask,
  locale,
}: {
  heading: string;
  heightLabel: string;
  height: number;
  length: number;
  ask: { label: string; number: string } | null;
  locale: LocaleCode;
}) {
  const [height, setHeight] = useState(startHeight);
  const [cm, setCm] = useState(within(startLength, startHeight));
  const [held, setHeld] = useState(false);
  const section = useRef<HTMLElement>(null);
  const stand = useRef<HTMLDivElement>(null);
  const finger = useRef<{ y: number; cm: number } | null>(null);
  const touched = useRef(false);
  const rtl = readsRtl(locale);
  const place = resolveI18n(ENDS_AT[placeOf(cm, height)], locale);
  const [least, most] = lengthsFor(height);
  const k = cm / height / TO_FLOOR;
  const unit = tell(locale, "سم", "cm", "سم");

  // It pulls its own hem once, the first time it is seen.
  useEffect(() => {
    const el = section.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timers: number[] = [];
    const see = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting) return;
        see.disconnect();
        const later = (ms: number, to: number) => window.setTimeout(() => !touched.current && setCm(within(to, startHeight)), ms);
        timers = [later(250, startHeight * 0.6), later(1150, startLength)];
      },
      { threshold: 0.45 },
    );
    see.observe(el);
    return () => {
      see.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [startHeight, startLength]);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    touched.current = true;
    finger.current = { y: e.clientY, cm };
    setHeld(true);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const f = finger.current;
    const full = stand.current?.clientHeight;
    if (f && full) setCm(within(f.cm + ((e.clientY - f.y) / full) * height * TO_FLOOR, height));
  };
  const up = () => {
    finger.current = null;
    setHeld(false);
  };
  const key = (e: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
    if (!by) return;
    e.preventDefault();
    touched.current = true;
    setCm((was) => within(was + by, height));
  };
  // The dress keeps its length; it is she who is taller now.
  const grow = (by: number) => {
    touched.current = true;
    const next = Math.min(TALLEST, Math.max(SHORTEST, height + by));
    setHeight(next);
    setCm((was) => within(was, next));
  };

  const message = tell(
    locale,
    `مرحبا، طولي ${height} سم وأريد نفنوف ${place}، يعني تقريباً ${cm} سم من الچتف.`,
    `Hi, I am ${height} cm tall and I am looking for a dress ${place}, so about ${cm} cm from the shoulder.`,
    `سڵاو، باڵام ${height} سمە و کراسێکم دەوێت ${place}، واتە نزیکەی ${cm} سم لە شانەوە.`,
  );
  const arabic = /\p{Script=Arabic}/u.test(heading);
  const step = "flex h-14 w-12 items-center justify-center disabled:opacity-35 lg:h-16 lg:w-16";
  return (
    <section
      ref={section}
      data-hem-length=""
      data-held={held ? "" : undefined}
      className={cn("hem-length relative", !rtl && "hem-ltr")}
      style={{ ["--k" as string]: k.toFixed(4), ["--narrow" as string]: spread(k).toFixed(3) }}
    >
      <style href="bk-hem-length" precedence="bk-sections">{CSS}</style>
      <div className="hem-room absolute inset-0 overflow-hidden bg-[#eba88f]">
        <ScenePhoto src={`${PHOTOS}/hall.webp`} wide={`${PHOTOS}/hall-wide.webp`} className="object-bottom" />
      </div>
      <div ref={stand} className="hem-stand">
        <span aria-hidden="true" className="absolute -bottom-[2.5%] left-[12%] h-[4%] w-[86%] rounded-[50%] bg-[#8d3413] opacity-50 blur-md" />
        <Image src={`${PHOTOS}/heels.webp`} alt="" width={640} height={369} sizes="(min-width:1024px) 14vw, 32vw" className="hem-shoes" />
        <div aria-hidden="true" className="hem-dress absolute inset-0">
          {["hem-skirt", "hem-edge"].map((part) => (
            <Image key={part} src={`${PHOTOS}/dress.webp`} alt="" width={648} height={1530} sizes="(min-width:1024px) 20vw, 52vw" className={part} />
          ))}
        </div>
        <button
          type="button"
          role="slider"
          aria-orientation="vertical"
          aria-label={tell(locale, "طول النفنوف", "Length of the dress", "درێژی کراسەکە")}
          aria-valuemin={least}
          aria-valuemax={most}
          aria-valuenow={cm}
          aria-valuetext={`${cm} ${unit} ${place}`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={key}
          className={cn("hem-at left-1/2 z-[1] -ml-8 -mt-8 flex h-16 w-16 cursor-ns-resize touch-none items-center justify-center rounded-full lg:-ml-10 lg:-mt-10 lg:h-20 lg:w-20")}
        >
          <span className={cn("flex h-12 w-12 items-center justify-center rounded-full bg-[#fff1e6] shadow-[0_6px_18px_rgb(90_10_0/.35)] transition-transform duration-200 lg:h-16 lg:w-16", held && "scale-110")}>
            <svg viewBox="0 0 24 24" className="h-7 w-7 lg:h-9 lg:w-9" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m7 9 5-5 5 5M7 15l5 5 5-5" />
            </svg>
          </span>
        </button>
        <p aria-hidden="true" className={cn("hem-at hem-cm pointer-events-none -translate-y-[58%] font-bk-display font-extrabold leading-none", rtl && "[direction:rtl]")}>
          <span className="block tabular-nums leading-[.95]">{cm}</span>
          <span className="mt-1 block leading-tight lg:mt-3">{`${unit} ${place}`}</span>
        </p>
      </div>

      <div className={cn("hem-side lg:flex lg:flex-col lg:gap-7", rtl ? "text-right lg:items-end" : "text-left lg:items-start")}>
        <h2 className="hem-title text-balance font-bk-display font-extrabold leading-[1.2]" style={{ fontSize: largestType(bare(heading), { wide: "var(--word-wide)", high: "var(--word-high)", leading: 1.2, stretch: arabic ? 0.94 : 1.04 }) }}>
          {heading}
        </h2>
        <div className={cn("hem-ask flex items-stretch gap-2 lg:flex-col lg:gap-4", rtl ? "flex-row-reverse lg:items-end" : "lg:items-start")}>
          <div className={cn("flex items-center rounded-full bg-[#fff1e6] text-[#3c0507]", rtl && "flex-row-reverse")}>
            <button type="button" disabled={height <= SHORTEST} onClick={() => grow(-5)} aria-label={tell(locale, "أقصر", "Shorter", "کورتتر")} className={cn(step, PRESSABLE)}>
              <MaterialIcon name="remove" className="text-2xl" />
            </button>
            <span className="flex min-w-16 flex-col items-center justify-center lg:min-w-32">
              <span className="whitespace-nowrap text-[.8125rem] font-semibold leading-tight lg:text-base">{heightLabel}</span>
              <output className="font-bk-display text-2xl font-extrabold leading-none tabular-nums lg:text-[2rem]">{height}</output>
            </span>
            <button type="button" disabled={height >= TALLEST} onClick={() => grow(5)} aria-label={tell(locale, "أطول", "Taller", "درێژتر")} className={cn(step, PRESSABLE)}>
              <MaterialIcon name="add" className="text-2xl" />
            </button>
          </div>
          {ask && (
            <a
              href={`https://wa.me/${ask.number}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("inline-flex min-h-14 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#b80d16] px-5 font-bold text-[#fff1e6] lg:min-h-16 lg:flex-none lg:px-9 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}
            >
              <WhatsAppIcon className="h-5 w-5 shrink-0" shadow={false} />
              {ask.label}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
