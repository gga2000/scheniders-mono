"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { lineCarriesClips } from "../../../helpers/clip-connection";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { emWidth } from "../../t3/mist/letters";
import { ScenePhoto } from "../../t3/shared";
import { openWord } from "../stretch-word";
import { tell } from "../tell";
import { hemMask } from "./hem";
import { AT_REST } from "./moments";
import { CREAM, ON_WHITE, PHOTOS, SHADE } from "./room";
import { VIEW, turningDress, type TurningDress } from "./spinning";

// Two lengths rule the scene: how large the word is, and how tall the dress
// hangs in what is left. The dress hangs from the word, its neckline just
// over the last stroke; the canvas is laid around it. `--open` runs from 0
// to 1 as the skirt opens.
const TALL = AT_REST[3] - AT_REST[1];
const part = (n: number) => (n / TALL).toFixed(4);
const CSS = `
.dress-spin{--tall:clamp(33rem,calc(100svh - var(--above,2.25rem)),58rem);--foot:7.4rem;--big:min(calc(90vw / var(--wide)),calc(var(--tall)*.225));--dress:min(114vw,calc(var(--tall) - 4rem - var(--foot) - var(--big)),36rem);--gap:calc(var(--open,0)*.9em);height:var(--tall);margin-bottom:-1.3rem;overflow-x:clip;color:${CREAM}}
.dress-room{${hemMask("6.5rem", "1.5rem")}}
.dress-canvas,.dress-still{position:absolute;left:50%;bottom:var(--foot)}
.dress-canvas{width:calc(var(--dress)*${part(VIEW.w)});height:calc(var(--dress)*${part(VIEW.h)});margin-left:calc(var(--dress)*-${part((AT_REST[0] + AT_REST[2]) / 2 - VIEW.left)});margin-bottom:calc(var(--dress)*-${part(VIEW.top + VIEW.h - AT_REST[3])})}
.dress-still{width:calc(var(--dress)*${part(AT_REST[2] - AT_REST[0])});height:var(--dress);transform:translateX(-50%)}
.dress-word{position:absolute;inset-inline:0;bottom:calc(var(--foot) + var(--dress) - .29em);display:flex;justify-content:center;font-size:var(--big);line-height:1.3;white-space:nowrap;transform:scale(calc(var(--wide)/(var(--wide) + var(--open,0)*.9)));transform-origin:50% 87%}
.dress-line{width:calc(var(--gap) + var(--apart,.06em));margin-inline:-.03em;overflow:hidden}
@media (min-width:1024px){
.dress-spin{--tall:clamp(36rem,calc(100svh - var(--above,2.25rem)),64rem);--foot:4.5rem;--dress:min(74svh,44vw,46rem);--big:min(calc((45vw - var(--dress)*.24) / var(--side)),36svh);--gap:auto}
.dress-word{justify-content:space-between;padding-inline:calc(5.5vw - var(--open,0)*2.5vw);bottom:calc(var(--foot) + min(var(--dress)*.62,var(--tall) - var(--foot) - 6.5rem - 1em) - .425em);transform:none}
.dress-line{flex:1;margin-inline:-.03em}
}
`;

interface Finger {
  at: number;
  x: number;
  t: number;
  speed: number;
}

export function DressSpinClient({
  word,
  colours,
  shop,
  locale,
}: {
  word: string;
  colours: { label: string; hex: string }[];
  shop: { label: string; href: string } | null;
  locale: LocaleCode;
}) {
  const [worn, setWorn] = useState(0);
  const [ready, setReady] = useState(false);
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dress = useRef<TurningDress | null>(null);
  const finger = useRef<Finger | null>(null);
  const rtl = readsRtl(locale);
  const arabic = /\p{Script=Arabic}/u.test(word);
  const { first, last, joined } = openWord(word);
  const wide = (text: string) => Number((emWidth(text) * (arabic ? 0.92 : 1.02)).toFixed(2));

  // The next colour in the shop's own order; read when a turn begins.
  const order = useRef({ worn, hexes: colours.map((c) => c.hex) });
  useEffect(() => {
    order.current = { worn, hexes: colours.map((c) => c.hex) };
  });

  /** Fetches the twirl once and turns the dress into `into`. */
  const begin = useRef<(into?: string) => void>(() => undefined);
  useEffect(() => {
    const el = canvas.current;
    const box = section.current;
    if (!el || !box) return;
    let gone = false;
    let asked = false;
    begin.current = (into) => {
      if (dress.current) return dress.current.twirl(into);
      if (asked) return;
      asked = true;
      const dots = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(el.clientWidth * dots);
      el.height = Math.round(el.clientHeight * dots);
      const { hexes, worn: now } = order.current;
      turningDress(
        el,
        { sheet: `${PHOTOS}/spin.webp`, rest: `${PHOTOS}/dress.webp`, soft: `${PHOTOS}/spin-shadow.webp` },
        { colour: hexes[now], onWhite: ON_WHITE, shade: SHADE },
        {
          onFlare: (open) => box.style.setProperty("--open", open.toFixed(4)),
          nextColour: () => order.current.hexes[(order.current.worn + 1) % order.current.hexes.length],
          onRest: (hex) => setWorn(Math.max(0, order.current.hexes.indexOf(hex))),
        },
      ).then(
        (made) => {
          if (gone) return made?.free();
          if (!made) return;
          dress.current = made;
          setReady(true);
          // It shows once, by itself, what a finger can do.
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) made.twirl(into ?? hexes[now]);
        },
        // The photos never came: the dress hangs still and the page works.
        () => undefined,
      );
    };
    const see = new IntersectionObserver(([seen]) => {
      if (!seen.isIntersecting) return;
      see.disconnect();
      // On a poor line it waits for the first touch.
      if (lineCarriesClips()) begin.current();
    });
    see.observe(el);
    return () => {
      gone = true;
      see.disconnect();
      dress.current?.free();
      dress.current = null;
    };
  }, []);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!dress.current) return begin.current(order.current.hexes[(order.current.worn + 1) % order.current.hexes.length]);
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { at: e.clientX, x: e.clientX, t: e.timeStamp, speed: 0 };
    dress.current.hold();
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    const wide = canvas.current?.clientWidth;
    if (!f || !wide) return;
    const dt = Math.max(1, e.timeStamp - f.t);
    f.speed += (((e.clientX - f.x) / wide / dt) * 1000 - f.speed) * 0.5;
    f.x = e.clientX;
    f.t = e.timeStamp;
    dress.current?.turn((e.clientX - f.at) / wide);
  };
  const up = () => {
    const f = finger.current;
    finger.current = null;
    if (!f || !dress.current) return;
    // A tap is a small push.
    if (Math.abs(f.x - f.at) < 6) {
      dress.current.let_go(0);
      dress.current.twirl();
    } else dress.current.let_go(f.speed);
  };

  // Drawn left to right, so what is read first stands on the right in Arabic.
  const read = joined ? [`${first}\u200d`, "ـ".repeat(90), `\u200d${last}`] : [first, "", last];
  const parts = arabic ? [...read].reverse() : read;
  return (
    <section
      ref={section}
      data-dress-spin=""
      className="dress-spin relative z-[2]"
      style={{ "--wide": wide(word), "--side": Math.max(wide(first), wide(last)) } as React.CSSProperties}
    >
      <style href="bk-dress-spin" precedence="bk-sections">{CSS}</style>
      <div className="dress-room absolute inset-0 overflow-hidden bg-[#a3070a]">
        <ScenePhoto src={`${PHOTOS}/room.webp`} wide={`${PHOTOS}/room-wide.webp`} priority className="object-bottom" />
      </div>
      <h1 aria-label={word} className="dress-word font-bk-display font-extrabold [direction:ltr]" style={joined || !/\s/.test(word.trim()) ? undefined : ({ "--apart": ".3em" } as React.CSSProperties)}>
        {parts.map((text, i) => (
          <span key={i} aria-hidden="true" className={cn(arabic && "[direction:rtl]", i === 0 ? "justify-self-end" : i === 1 ? "dress-line" : "justify-self-start")}>
            {text}
          </span>
        ))}
      </h1>
      <Image src={`${PHOTOS}/dress.webp`} alt="" width={648} height={1530} priority sizes="(min-width:1024px) 20vw, 48vw" className={cn("dress-still", ready && "opacity-0")} />
      <canvas ref={canvas} aria-hidden="true" className="dress-canvas pointer-events-none" />
      <div
        aria-hidden="true"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="absolute inset-x-0 bottom-24 top-16 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      />
      <div className={cn("absolute inset-x-0 bottom-7 flex items-center justify-between gap-3 px-5 lg:bottom-14 lg:px-16", rtl && "flex-row-reverse")}>
        {shop && (
          <StoreLink href={shop.href} className={cn("inline-flex h-14 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#fff0e2] px-7 text-lg font-bold text-[#8c0b10] max-[400px]:px-5 max-[400px]:text-base lg:h-[4.25rem] lg:px-10 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}>
            {shop.label}
            <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
          </StoreLink>
        )}
        {colours.length > 1 && (
          <div role="group" aria-label={tell(locale, "الألوان", "Colours", "ڕەنگەکان")} className={cn("flex min-w-0", rtl && "flex-row-reverse")}>
            {colours.map((c, i) => (
              <button
                key={c.hex}
                type="button"
                aria-label={c.label}
                aria-pressed={i === worn}
                onClick={() => begin.current(c.hex)}
                className="flex h-12 w-11 min-w-9 items-center justify-center lg:h-16 lg:w-14"
              >
                <span
                  className={cn("block h-7 w-7 rounded-full ring-2 ring-offset-[3px] ring-offset-[#8c0b10] transition-[box-shadow] lg:h-9 lg:w-9", i === worn ? "ring-[#fff0e2]" : "ring-[#fff0e2]/35")}
                  style={{ backgroundColor: c.hex }}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
