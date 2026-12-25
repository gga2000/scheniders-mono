"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { useGiftFlow } from "../../../helpers/gift-flow-store";
import { giftString } from "../../../helpers/gift-strings";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { holdable } from "../drag";
import { quiet } from "../gl";
import { useWide } from "../stage";
import { bowFilm, type Bow } from "./bow";

const PHOTOS = "/example-products/looks/t9_qardeela";

/** The film of the ribbon over each of the two photographs: its moments, in
 *  seconds, and how far the finger pulls, as a part of the photo's width. */
const FILMS = {
  tall: { file: "ribbon", moves: 0.4, loose: 2.6, gone: 4.2, reach: 0.5 },
  wide: { file: "ribbon-wide", moves: 0.6, loose: 2.4, gone: 3.85, reach: 0.16 },
} as const;

/** How long the lid takes to come back down on the box. */
const LID_BACK = 520;

const CSS = `
.gift{--h:clamp(33rem,calc(100svh - 2.25rem),52rem);--sw:max(100vw,calc(var(--h)/1.5));--sh:calc(var(--sw)*1.77778);--sink:0px;--front:.4125;--card:calc(var(--sh)*.3);--top:4.9rem;height:var(--h)}
.gift-stage{width:var(--sw);height:var(--sh);bottom:var(--sink)}
.gift-mouth{inset:-50% 0 calc(var(--front)*100%)}
.gift-card{left:49.8%;bottom:calc(var(--sh)*-.034);height:min(var(--card),calc(var(--h) - var(--sh)*(var(--front) - .034) - var(--sink) - var(--top)));aspect-ratio:4/5;margin-inline:auto;translate:-50% 0;transform:translateY(112%)}
.gift-lid{left:23.889%;top:49.844%;width:51.944%;height:13.281%;opacity:0}
.gift-film{inset:0;width:100%;height:100%}
.gift-grip{left:18%;top:46%;width:64%;height:48%}
.gift-tied{transition:opacity 260ms}
[data-gift=open] .gift-tied,[data-gift=closing] .gift-tied{opacity:0}
[data-gift=open] .gift-film,[data-gift=closing] .gift-film{visibility:hidden}
[data-gift=open] .gift-lid{animation:gift-off 820ms cubic-bezier(.45,.02,.75,.5) both}
[data-gift=closing] .gift-lid{animation:gift-on ${LID_BACK}ms cubic-bezier(.4,0,.7,1) both}
[data-gift=open] .gift-card{animation:gift-up 760ms cubic-bezier(.2,1.25,.4,1) 170ms both}
[data-gift=closing] .gift-card{animation:gift-down 240ms ease-in both}
.gift-word{transition:opacity 260ms}
[data-gift=open] .gift-word,[data-gift=closing] .gift-word{opacity:0}
.gift-in{animation:gift-in 420ms cubic-bezier(.2,.8,.3,1) 620ms both}
@keyframes gift-off{0%{opacity:1;transform:none}18%{transform:translate(1%,-30%) rotate(-6deg)}100%{opacity:1;transform:translate(46%,-640%) rotate(42deg)}}
@keyframes gift-on{0%{opacity:1;transform:translate(6%,-520%) rotate(-16deg)}62%{transform:none}78%{transform:translateY(-11%) rotate(1.6deg)}100%{opacity:1;transform:none}}
@keyframes gift-up{from{transform:translateY(112%)}to{transform:none}}
@keyframes gift-down{from{transform:none}to{transform:translateY(112%)}}
@keyframes gift-in{from{opacity:0;transform:translateY(10px)}}
.gift-says{height:calc(var(--sh)*var(--front) + var(--sink))}
.gift-front{width:calc(var(--sw)*.46);height:calc(var(--sh)*.176);--wide:calc(var(--sw)*.44);--high:calc(var(--sh)*.092)}
@media (min-width:1024px){
.gift{--h:clamp(36rem,calc(100svh - 2.25rem),62rem);--sw:max(100vw,calc(var(--h)*1.77778));--sh:calc(var(--sw)*.5625);--sink:max(calc(var(--h) - var(--sh)),calc(var(--sh)*-.12));--front:.5;--card:calc(var(--sh)*.43);--top:6.4rem}
.gift-card{left:25.6%}
.gift-lid{left:12.187%;top:44.167%;width:26.719%;height:12.222%}
.gift-film{right:auto;width:60%;-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent)}
.gift-grip{left:10%;top:32%;width:32%;height:62%}
.gift-says,.gift-front{width:auto;height:auto}
.gift-front{--wide:44vw;--high:calc(var(--h)*.4)}
}
@media (prefers-reduced-motion:reduce){
.gift-tied,.gift-word{transition:none}
[data-gift] :is(.gift-lid,.gift-card,.gift-in){animation:none}
[data-gift=open] .gift-card{transform:none}
}
`;

type Moment = "tied" | "open" | "closing" | "tying";

export function RibbonPullClient({ heading, another, gifts, locale }: { heading: string; another: string; gifts: SlimProduct[]; locale: LocaleCode }) {
  const [at, setAt] = useState(0);
  const [moment, setMoment] = useState<Moment>("tied");
  const [touched, setTouched] = useState(false);
  const [mayRoll, setMayRoll] = useState(false);
  /** The film stands on its first picture and can take the photo's place. */
  const [rolling, setRolling] = useState(false);
  const wide = useWide();
  const reel = useRef<HTMLVideoElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const bow = useRef<Bow | null>(null);
  const pulledAt = useRef(0);
  const later = useRef(0);
  const flowOnPage = useGiftFlow((s) => s.mounted > 0);
  const openFlow = useGiftFlow((s) => s.open);
  const rtl = readsRtl(locale);
  const gift = gifts[at % Math.max(1, gifts.length)] as SlimProduct | undefined;
  const after = gifts[(at + 1) % Math.max(1, gifts.length)] as SlimProduct | undefined;
  const film = FILMS[wide ? "wide" : "tall"];

  // The film is asked for when the page has all it needs to be read and bought from.
  useEffect(() => {
    const line = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (quiet() || line?.saveData) return;
    const start = () => setMayRoll(true);
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
  useEffect(() => () => window.clearTimeout(later.current), []);

  useEffect(() => {
    const held = grip.current;
    const roll = reel.current;
    if (!held) return;
    let made: Bow | null = null;
    const undone = () => setMoment("open");
    const first = () => setRolling(true);
    const ready = () => {
      if (!roll) return;
      made = bowFilm(roll, { ...film, reach: film.reach * (held.parentElement?.clientWidth ?? 0) }, { touched: () => setTouched(true), gone: undone });
      bow.current = made;
    };
    if (roll) {
      roll.addEventListener("seeked", first, { once: true });
      if (roll.readyState >= 2) ready();
      else roll.addEventListener("loadeddata", ready, { once: true });
    }
    let from = 0;
    const off = holdable(held, "down", {
      take: (_, y) => {
        from = y;
        setTouched(true);
        made?.grab(y);
        return true;
      },
      move: (_, y) => {
        if (Math.abs(y - from) > 5) pulledAt.current = performance.now();
        if (made) made.drag(y);
        else if (y - from > 60) undone();
      },
      drop: () => made?.drop(),
    });
    return () => {
      off();
      roll?.removeEventListener("seeked", first);
      roll?.removeEventListener("loadeddata", ready);
      made?.free();
      bow.current = null;
      setRolling(false);
    };
  }, [mayRoll, film]);

  const pull = () => {
    // A mouse that has just pulled it lets go with a click as well.
    if (performance.now() - pulledAt.current < 80) return;
    setTouched(true);
    if (bow.current && rolling) bow.current.pull();
    else setMoment("open");
  };
  const again = () => {
    setMoment("closing");
    later.current = window.setTimeout(
      async () => {
        setMoment("tying");
        await bow.current?.tie();
        setAt((i) => i + 1);
        setMoment("tied");
      },
      quiet() ? 0 : LID_BACK,
    );
  };

  const size = (words: string, leading: number) => ({ fontSize: `min(${largestType(words, { wide: "var(--wide)", high: "var(--high)", leading, stretch: 1 })},var(--most,99rem))` });
  const solid = cn("flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#fdf6dc] px-4 text-lg font-bold leading-tight text-[#06351f] lg:min-h-16 lg:px-11 lg:text-xl", PRESSABLE);
  const give = giftString("give_it", locale);

  return (
    <section data-gift={moment} className="gift relative select-none overflow-hidden bg-[#0a7a45] text-[#fdf6dc]">
      <style href="bk-ribbon-pull" precedence="bk-sections">{CSS}</style>
      <div className="gift-stage absolute left-1/2 -translate-x-1/2">
        <ScenePhoto src={`${PHOTOS}/gift-open.webp`} wide={`${PHOTOS}/gift-open-wide.webp`} />
        <div aria-hidden="true" className="gift-mouth pointer-events-none absolute overflow-hidden">
          <div className="gift-card absolute overflow-hidden rounded-[.9rem] bg-[#eef4e4] shadow-[0_10px_36px_rgb(0_40_20/.5)] lg:rounded-[1.4rem]">
            {/* The next one waits under it, so it is never fetched late. */}
            {touched && after?.image && after !== gift && <FillPhoto key={after.image} src={after.image} sizes="(min-width:1024px) 27vw, 62vw" />}
            {gift?.image && <FillPhoto key={gift.image} src={gift.image} sizes="(min-width:1024px) 27vw, 62vw" />}
          </div>
        </div>
        <div aria-hidden="true" className="gift-tied pointer-events-none absolute inset-0">
          <ScenePhoto src={`${PHOTOS}/gift-tied.webp`} wide={`${PHOTOS}/gift-tied-wide.webp`} priority />
        </div>
        {mayRoll && (
          <video key={film.file} ref={reel} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} className={cn("gift-film pointer-events-none absolute", !rolling && "invisible")}>
            <source src={`${PHOTOS}/${film.file}.webm`} type="video/webm" />
            <source src={`${PHOTOS}/${film.file}.mp4`} type="video/mp4" />
          </video>
        )}
        <div aria-hidden="true" className="gift-lid pointer-events-none absolute">
          <ScenePhoto src={`${PHOTOS}/gift-lid.webp`} wide={`${PHOTOS}/gift-lid-wide.webp`} />
        </div>
        <button
          ref={grip}
          type="button"
          aria-label={heading}
          inert={moment !== "tied"}
          onClick={pull}
          className="gift-grip absolute cursor-grab active:cursor-grabbing"
        />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgb(0_48_26/.55),transparent_42%)] lg:bg-[linear-gradient(rgb(0_48_26/.4),transparent_34%)]" />

      <h1
        className={cn("gift-word pointer-events-none absolute inset-x-0 top-[5.25rem] text-balance px-5 text-center font-bk-display font-black leading-[1.2] [--high:calc(var(--h)_-_var(--sh)*.545_-_6.6rem)] [--wide:86vw] lg:inset-x-auto lg:right-[4.5vw] lg:top-[22%] lg:w-[50vw] lg:px-0 lg:[--high:calc(var(--h)*.5)] lg:[--wide:48vw]", rtl ? "lg:text-right" : "lg:text-left")}
        style={size(heading, 1.2)}
      >
        {heading}
      </h1>

      {moment === "open" && (
        <div className={cn("gift-says gift-in pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center lg:inset-x-auto lg:bottom-auto lg:right-[4.5vw] lg:top-[22%] lg:w-[48vw]", rtl ? "lg:items-end" : "lg:items-start")}>
          {gift && (
            <StoreLink href={gift.href} className={cn("gift-front pointer-events-auto flex flex-col items-center justify-center text-center [--most:3rem] lg:[--most:8rem]", rtl ? "lg:items-end lg:text-right" : "lg:items-start lg:text-left", PRESSABLE)}>
              <span className={cn("text-balance break-words font-bk-display font-black leading-[1.2]", rtl && "[direction:rtl]")} style={size(gift.name, 1.2)}>{gift.name}</span>
              <LookPrice product={{ price: gift.price, compare_at_price: gift.compare }} locale={locale} className="mt-1 justify-center font-bk-display text-[1.7rem] font-black leading-none lg:mt-6 lg:text-6xl" />
            </StoreLink>
          )}
          <div className={cn("pointer-events-auto mb-7 mt-auto flex w-full max-w-[26rem] gap-3 px-5 [&>*]:flex-auto lg:mb-0 lg:mt-12 lg:w-auto lg:max-w-none lg:px-0 lg:[&>*]:flex-none", rtl && "flex-row-reverse")}>
            {gift &&
              (flowOnPage && gift.quick ? (
                <button type="button" onClick={() => openFlow(gift.id)} className={solid}>
                  <MaterialIcon name="redeem" className="text-2xl" />
                  {give}
                </button>
              ) : (
                <StoreLink href={gift.href} className={solid}>
                  <MaterialIcon name="redeem" className="text-2xl" />
                  {give}
                </StoreLink>
              ))}
            {gifts.length > 1 && (
              <button type="button" onClick={again} className={cn("flex min-h-14 items-center justify-center gap-2 rounded-full bg-[rgb(0_48_26/.62)] px-4 text-lg font-bold leading-tight lg:min-h-16 lg:px-9 lg:text-xl", PRESSABLE)}>
                <MaterialIcon name="cached" className="text-2xl" />
                {another}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
