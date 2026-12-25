"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { holdable } from "../drag";
import { loadPhoto } from "../gl";
import { drawingIn } from "../stage";
import { combOver, type Comb } from "./comb";
import { hairCurtain, type Curl, type Hair } from "./hair";

const PHOTOS = "/example-products/looks/t9_khusla";

export interface HairKind {
  id: Curl;
  label: string;
  /** What the shop has for it. */
  product: SlimProduct | null;
}

const CSS = `
.hair-in{animation:hair-in 420ms cubic-bezier(.2,.8,.3,1) both}
@keyframes hair-in{from{opacity:0;transform:translateY(12px)}}
@media (prefers-reduced-motion:reduce){.hair-in{animation:none}}
`;

export function HairPartClient({
  word,
  line,
  question,
  suggests,
  kinds,
  shop,
  locale,
}: {
  word: string;
  line: string;
  question: string;
  suggests: string;
  kinds: HairKind[];
  shop: { label: string; href: string } | null;
  locale: LocaleCode;
}) {
  const [at, setAt] = useState<Curl | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [state, setState] = useState<"closed" | "combing" | "parted">("closed");
  const stage = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const comb = useRef<HTMLDivElement>(null);
  const hair = useRef<Hair | null>(null);
  const worn = useRef<Curl | null>(null);
  const rtl = readsRtl(locale);
  const found = kinds.find((k) => k.id === at)?.product ?? null;

  useEffect(() => {
    const host = place.current;
    const whole = stage.current;
    const wood = comb.current;
    if (!host || !whole || !wood) return;
    let hand: Comb | null = null;
    const stop = drawingIn(
      host,
      async (canvas, { w, h, dpr }) => {
        const strands = await loadPhoto(`${PHOTOS}/hair-straight.webp`);
        const made = hairCurtain(canvas, strands, { w, h, at: 0.5, opens: 0.38, top: w < 1024 ? 60 : 88, locks: Math.round(w / (w < 1024 ? 8 : 13)) }, dpr);
        if (!made) return null;
        if (worn.current) made.curl(worn.current);
        const over = combOver(wood, made, { w, h }, w < 1024 ? { x: 0.93, y: 0.49, turn: 13 } : { x: 0.9, y: 0.52, turn: 10 }, setState);
        return {
          ...made,
          over,
          free() {
            over.free();
            made.free();
          },
        };
      },
      (made) => {
        hair.current = made;
        hand = made?.over ?? null;
        setDrawn(made !== null);
      },
    );
    const inside = (x: number, y: number) => {
      const box = host.getBoundingClientRect();
      return [x - box.left, y - box.top] as const;
    };
    const hold = {
      take: (x: number, y: number) => {
        if (!hand) return false;
        hand.take(...inside(x, y));
        return true;
      },
      move: (x: number, y: number) => hand?.move(...inside(x, y)),
      drop: () => hand?.drop(),
    };
    const off = [holdable(wood, "any", hold), holdable(whole, "across", hold)];
    return () => {
      stop();
      off.forEach((one) => one());
    };
  }, []);

  const wear = (kind: Curl) => {
    setAt(kind);
    worn.current = kind;
    hair.current?.curl(kind);
  };
  const size = { fontSize: largestType(word, { wide: "var(--wide)", high: "var(--high)", leading: 1.3, stretch: 0.95 }) };
  const title = "pointer-events-none absolute inset-x-0 top-[18%] text-balance px-[12vw] text-center font-bk-display font-black leading-[1.3] [--high:26svh] [--wide:63vw] lg:top-[12%] lg:px-[26vw] lg:[--high:34svh] lg:[--wide:40vw]";

  return (
    <section data-hair-part="" className="relative h-[clamp(34rem,calc(100svh-2.25rem),54rem)] select-none overflow-hidden bg-[#c9763a] text-[#2c140a] lg:h-[clamp(36rem,calc(100svh-2.25rem),62rem)]">
      <style href="bk-hair-part" precedence="bk-sections">{CSS}</style>
      <div ref={stage} className="absolute inset-0">
        <ScenePhoto src={`${PHOTOS}/wall.webp`} wide={`${PHOTOS}/wall-wide.webp`} priority />
        {/* The names of the kinds stand low on the wall, where it is darkest. */}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(transparent,rgb(255_178_105/.45)_55%)]" />
        <div aria-hidden="true" style={size} className={title}>
          {word}
          {line && <p data-i18n-field="body_i18n" className="mt-1 font-bk-body text-xl font-bold leading-snug lg:-mt-1 lg:text-3xl">{line}</p>}
        </div>
        {/* Closed hair with the word on it, until the comb has come through. */}
        <div className={cn("absolute inset-0 transition-opacity duration-300", drawn && "opacity-0")}>
          <FillPhoto src={`${PHOTOS}/hair-straight.webp`} sizes="100vw" priority />
        </div>
        <div ref={place} aria-hidden="true" className="absolute inset-0" />
        <div className={cn("absolute inset-0 text-[#fff1e0] transition-opacity duration-200", state !== "closed" && "opacity-0")}>
          <h1 style={size} className={title}>{word}</h1>
        </div>
        <div ref={comb} aria-hidden="true" className="invisible absolute left-0 top-0 w-[31vw] cursor-grab drop-shadow-[0_10px_12px_rgb(30_8_0/.45)] active:cursor-grabbing lg:w-[11.5rem]">
          <Image src={`${PHOTOS}/comb-loose.webp`} alt="" width={572} height={700} sizes="(min-width:1024px) 184px, 31vw" loading="eager" draggable={false} className="h-auto w-full" />
        </div>
      </div>

      <div className={cn("pointer-events-none absolute inset-x-0 bottom-7 flex flex-col items-center transition-colors duration-300 lg:bottom-10", state === "parted" ? "delay-200" : "text-[#fff1e0]")}>
        <p data-i18n-field="question_i18n" className="text-lg font-bold lg:text-2xl">{question}</p>
        <div role="group" aria-label={question} className={cn("mt-3 flex gap-3 lg:mt-4 lg:gap-6", rtl && "flex-row-reverse")}>
          {kinds.map((k) => (
            <button key={k.id} type="button" onClick={() => wear(k.id)} aria-pressed={k.id === at} className={cn("pointer-events-auto flex flex-col items-center gap-1.5 text-base font-bold lg:text-xl", PRESSABLE)}>
              <span className={cn("relative block h-[4.5rem] w-[4.5rem] overflow-hidden rounded-full shadow-[0_6px_16px_rgb(44_20_10/.4)] transition-shadow duration-300 lg:h-24 lg:w-24", k.id === at && "shadow-[0_0_0_4px_#fff1e0,0_6px_16px_rgb(44_20_10/.4)]")}>
                <FillPhoto src={`${PHOTOS}/pick-${k.id}.webp`} sizes="96px" />
              </span>
              {k.label}
            </button>
          ))}
        </div>
        <div className="mt-5 flex min-h-[4.75rem] items-center lg:mt-7">
          {found ? (
            <StoreLink key={found.id} href={found.href} className={cn("hair-in pointer-events-auto flex w-[min(20.5rem,86vw)] items-center gap-3 rounded-full bg-[#fff1e0] p-2 text-[#2c140a] shadow-[0_12px_28px_rgb(44_20_10/.35)] lg:w-[24rem]", rtl ? "flex-row-reverse text-right" : "text-left", PRESSABLE)}>
              <span className="relative block h-[3.75rem] w-[3.75rem] shrink-0 overflow-hidden rounded-full bg-[#e8c9a8] lg:h-[4.5rem] lg:w-[4.5rem]">
                {found.image && <FillPhoto src={found.image} sizes="72px" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold opacity-80">{suggests}</span>
                <span className={cn("line-clamp-1 text-base font-bold leading-snug lg:text-lg", rtl && "[direction:rtl]")}>{found.name}</span>
                <LookPrice product={{ price: found.price, compare_at_price: found.compare }} locale={locale} className="text-base font-extrabold leading-snug" />
              </span>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-bk-primary text-bk-on-primary">
                <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
              </span>
            </StoreLink>
          ) : (
            shop && (
              <StoreLink href={shop.href} className={cn("pointer-events-auto inline-flex min-h-14 items-center gap-2.5 rounded-full bg-[#fff1e0] px-7 text-lg font-bold text-[#2c140a] shadow-[0_12px_28px_rgb(44_20_10/.35)] lg:min-h-16 lg:px-10 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}>
                {shop.label}
                <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
              </StoreLink>
            )
          )}
        </div>
      </div>
    </section>
  );
}
