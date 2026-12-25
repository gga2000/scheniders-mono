"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, type SlimProduct } from "../../t3/shared";
import { useAddProducts } from "../../t3/use-add";
import { largestType } from "../../t6/type-size";
import { holdable } from "../drag";
import { loadPhoto, quiet } from "../gl";
import { drawingIn, titleFont } from "../stage";
import { zipSlider, type Sides, type Slider, type SliderPlan } from "./slider";
import { halves, zipOpening, type Zip } from "./zip";

const PHOTOS = "/example-products/looks/t9_janta";
const INK = "#2a1a02";

/** The photo of one side of the zip: how it repeats, its teeth, its tape. */
const STRIP = { ratio: 1.24826, teeth: 20, tape: 0.261, lock: 0.03 };
/** Where the slider waits under the bag's band, and how far each side opens
 *  (parts of the stage's width and height). */
const RUNS = {
  tall: { top: 62, opens: 0.47, soon: 0.26, gone: 1.5 },
  wide: { top: 84, opens: 0.475, soon: 0.42, gone: 2.1 },
};
const WIDE = "(min-width:1024px)";

const CSS = `
.zip{--h:clamp(33rem,calc(100svh - 2.25rem),54rem);--strip:min(57.5vw,300px);--hole:calc(var(--strip)*.2665);height:var(--h)}
.zip-stage{top:3.75rem}
.zip-side{top:0;bottom:0;background:linear-gradient(100deg,rgb(255 240 190/.1),transparent 40%),url(${PHOTOS}/zip.webp) right top/var(--strip) auto repeat-y #f6ca5e;translate:calc(var(--apart,0px)*var(--to)) 0}
.zip-left{--to:-1;left:0;right:calc(50% - var(--strip)*.03)}
.zip-right{--to:1;right:0;left:calc(50% - var(--strip)*.03);scale:-1 1;background-position:0 0,right calc(var(--strip)*.0312);filter:brightness(.9)}
.zip-word{top:56%;line-height:1.3;color:${INK};text-shadow:0 1.5px 0 rgb(255 240 190/.6);transform:translateY(-50%);translate:calc(var(--apart,0px)*var(--to)) 0}
.zip-draws[data-drawn=true]>span{visibility:hidden;transition:visibility 0s 280ms}
.zip-draws>canvas{animation:zip-show 260ms both}
@keyframes zip-show{from{opacity:0}}
.zip-dusk{height:calc(var(--strip)*.66);background:radial-gradient(calc(var(--strip)*.8) 100% at 50% 0,#80540f 30%,rgb(128 84 15/0))}
.zip-carrier{left:calc(50% - var(--strip)/2);width:var(--strip);height:calc(var(--strip)*1.38);transform:translate3d(0,62px,0);will-change:transform}
.zip-carrier>img{max-width:none;left:calc(50% + var(--strip)*var(--x));top:calc(var(--strip)*var(--y));width:calc(var(--strip)*var(--w))}
.zip-pull{transform-origin:49.86% 1.82%}
.zip-new{animation:zip-new 380ms cubic-bezier(.2,.8,.3,1) both}
@keyframes zip-new{from{opacity:0;transform:scale(1.05)}}
.zip-photo{flex:100 1 0;min-height:0;max-height:125vw}
.zip-says{flex:1 0 14rem;--wide:calc(100vw - 6.5rem);--high:4.4rem;--most:2.5rem}
@media (min-width:1024px){
.zip{--h:clamp(36rem,calc(100svh - 2.25rem),62rem);--strip:clamp(280px,21vw,400px)}
.zip-stage{top:5.75rem}
.zip-carrier{transform:translate3d(0,84px,0)}
.zip-photo,.zip-says{flex:none;width:50%;max-height:none}
.zip-says{--wide:31vw;--high:calc(var(--h)*.36);--most:6.5rem}
}
@media (prefers-reduced-motion:reduce){.zip-new,.zip-draws>canvas{animation:none}}
`;

const PARTS = [
  { name: "body", x: -0.1427, y: -0.1796, w: 0.2841, size: [178, 278] },
  { name: "pull", x: -0.1233, y: 0.1635, w: 0.2432, size: [152, 739] },
  { name: "bridge", x: -0.0422, y: 0.0918, w: 0.0804, size: [50, 85] },
] as const;

export function ZipOpenClient({ word, button, things, locale }: { word: string; button: string; things: SlimProduct[]; locale: LocaleCode }) {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [added, setAdded] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const carrier = useRef<HTMLDivElement>(null);
  const pull = useRef<HTMLImageElement>(null);
  const dusk = useRef<HTMLSpanElement>(null);
  const slider = useRef<Slider | null>(null);
  const pulledAt = useRef(0);
  const add = useAddProducts();
  const rtl = readsRtl(locale);
  const thing = things[at % things.length];
  const after = things[(at + 1) % things.length];
  const { right, left, rtl: wordRtl } = halves(word);

  useEffect(() => {
    const box = host.current;
    const held = carrier.current;
    const tab = pull.current;
    const dark = dusk.current;
    if (!box || !held || !tab || !dark) return;
    const runs = () => RUNS[window.matchMedia(WIDE).matches ? "wide" : "tall"];

    // Until the zip is drawn, and on a phone that cannot draw it, the two
    // sides part like curtains.
    const curtains: Sides = {
      at: (y, wide) => {
        const { top, opens } = runs();
        const far = Math.max(0, Math.min(1, (y - top) / (box.clientHeight - top)));
        box.style.setProperty("--apart", `${(box.clientWidth * opens * wide * far).toFixed(1)}px`);
      },
    };
    const run = (sides: Sides) => {
      const [w, h, strip] = [box.clientWidth, box.clientHeight, held.offsetWidth];
      const { top, gone } = runs();
      const plan: SliderPlan = { middle: w / 2, top, enough: h * 0.4, seen: h * 0.96, gone: h * gone, hangs: strip * 0.185, tooth: (strip * STRIP.ratio) / STRIP.teeth };
      const from = slider.current?.place() ?? null;
      slider.current?.free();
      // Light falls into the bag as the zip runs down.
      const lit: Sides = {
        at: (y, wide) => {
          dark.style.opacity = Math.max(0, 1 - (y - top) / (h * 0.22)).toFixed(3);
          sides.at(y, wide);
        },
      };
      slider.current = zipSlider({ carrier: held, pull: tab }, plan, lit, from, (now) => {
        setOpen(now);
        if (!now) setAt((i) => i + 1);
      });
    };
    // The page only guesses how wide the word's letters are. With the real
    // font here, a half that is too long for its side makes both smaller.
    const fitted = () => {
      const both = [...box.querySelectorAll<HTMLElement>("[data-half]")];
      const room = box.clientWidth * 0.465 - held.offsetWidth * 0.2665;
      box.style.removeProperty("--fit");
      const longest = Math.max(1, ...both.map((half) => half.offsetWidth));
      box.style.setProperty("--fit", Math.min(1, room / longest).toFixed(3));
      return both[0];
    };
    const press = (zip: Zip) => {
      const half = fitted();
      if (!half) return;
      const [on, all] = [half.getBoundingClientRect(), box.getBoundingClientRect()];
      const size = Number.parseFloat(getComputedStyle(half).fontSize);
      zip.say({ ...halves(word), size, middle: on.top - all.top + on.height / 2, hole: held.offsetWidth * 0.2665 });
    };

    run(curtains);
    const stop = drawingIn(
      box,
      async (canvas, { w, h, dpr }) => {
        if (quiet()) return null;
        const [picture] = await Promise.all([loadPhoto(`${PHOTOS}/zip.webp`), titleFont(box, word, 800)]);
        const { opens, soon } = runs();
        const zip = zipOpening(canvas, { picture, ...STRIP }, { w, h, x: w / 2, strip: held.offsetWidth, opens: w * opens, soon: h * soon, ink: INK }, dpr);
        if (zip) press(zip);
        return zip;
      },
      (zip) => {
        setDrawn(zip !== null);
        run(zip ?? curtains);
      },
    );
    const inBox = (x: number, y: number) => {
      const all = box.getBoundingClientRect();
      return [x - all.left, y - all.top] as const;
    };
    let from = 0;
    const off = holdable(held, "down", {
      take: (x, y) => {
        from = y;
        setTouched(true);
        slider.current?.grab(...inBox(x, y));
        return true;
      },
      move: (x, y) => {
        if (Math.abs(y - from) > 5) pulledAt.current = performance.now();
        slider.current?.drag(...inBox(x, y));
      },
      drop: () => slider.current?.drop(),
    });
    return () => {
      stop();
      off();
      slider.current?.free();
      slider.current = null;
    };
  }, [word]);

  // Until someone takes it, the pull swings now and then.
  useEffect(() => {
    if (touched || quiet()) return;
    const first = window.setTimeout(() => slider.current?.nudge(), 700);
    const again = window.setInterval(() => slider.current?.nudge(), 4600);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [touched]);

  const tap = () => {
    // A mouse that has just pulled it lets go with a click as well.
    if (performance.now() - pulledAt.current < 80) return;
    setTouched(true);
    slider.current?.open();
  };
  const letters = { wide: "calc((46.5vw - var(--hole)) * var(--fit, 1))", high: "calc(min(21rem, var(--h) * .36) * var(--fit, 1))", leading: 1, stretch: 0.8 };
  const size = `min(${[right, left].filter(Boolean).map((half) => largestType(half.replace("\u200d", ""), letters)).join(",")})`;
  const solid = cn("flex min-h-14 flex-1 items-center justify-center gap-2 rounded-[1.1rem] bg-bk-primary px-4 text-lg font-bold leading-tight text-bk-on-primary lg:min-h-[4.25rem] lg:flex-none lg:px-12 lg:text-xl", PRESSABLE);

  return (
    <section data-zip={open ? "open" : "shut"} className="zip relative select-none overflow-hidden bg-[#f6ca5e] text-[#2a1a02]">
      <style href="bk-zip-open" precedence="bk-sections">{CSS}</style>
      <div className="zip-stage absolute inset-x-0 bottom-0">
        <div inert={!open} className="absolute inset-0 flex flex-col bg-bk-surface lg:flex-row">
          <div className="zip-photo relative overflow-hidden bg-bk-surface-alt">
            {/* The next one waits under it, so it is never fetched late. */}
            {touched && after.image && after !== thing && <FillPhoto key={after.image} src={after.image} sizes="(min-width:1024px) 50vw, 100vw" />}
            {thing.image && <FillPhoto key={thing.image} src={thing.image} sizes="(min-width:1024px) 50vw, 100vw" priority={at === 0} className="zip-new" />}
          </div>
          <div className={cn("zip-says flex min-w-0 flex-col items-center justify-center px-12 pb-5 pt-3 text-center lg:px-[9.5vw] lg:py-0", rtl ? "lg:items-end lg:text-right" : "lg:items-start lg:text-left")}>
            <StoreLink key={thing.id} href={thing.href} className={cn("zip-new flex max-w-full flex-col items-center", rtl ? "lg:items-end" : "lg:items-start")}>
              <span
                className={cn("max-w-full text-balance break-words font-bk-display font-extrabold leading-[1.3]", rtl && "[direction:rtl]")}
                style={{ fontSize: `min(${largestType(thing.name, { wide: "var(--wide)", high: "var(--high)", leading: 1.3, stretch: 1.03 })},var(--most))` }}
              >
                {thing.name}
              </span>
              <LookPrice product={{ price: thing.price, compare_at_price: thing.compare }} locale={locale} className="mt-1 font-bk-display text-[1.75rem] font-extrabold leading-none lg:mt-6 lg:text-6xl" />
            </StoreLink>
            <div className={cn("mt-5 flex w-full gap-3 lg:mt-12", rtl && "flex-row-reverse")}>
              {thing.quick ? (
                <button
                  type="button"
                  onClick={() => {
                    add([thing]);
                    setAdded(true);
                    slider.current?.shut();
                  }}
                  className={solid}
                >
                  <MaterialIcon name="shopping_bag" className="text-2xl" />
                  {button}
                </button>
              ) : (
                <StoreLink href={thing.href} className={solid}>{say(locale, "شوفها", "See it")}</StoreLink>
              )}
              {things.length > 1 && (
                <button
                  type="button"
                  aria-label={say(locale, "اللي بعدها", "Next")}
                  onClick={() => setAt((i) => i + 1)}
                  className={cn("flex size-14 shrink-0 items-center justify-center rounded-[1.1rem] bg-bk-surface-alt lg:size-[4.25rem]", PRESSABLE)}
                >
                  <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-3xl" />
                </button>
              )}
            </div>
          </div>
        </div>

        <span ref={dusk} aria-hidden="true" className="zip-dusk pointer-events-none absolute inset-x-0 top-0" />
        <div ref={host} aria-hidden="true" data-drawn={drawn} className="zip-draws pointer-events-none absolute inset-0 overflow-hidden font-bk-display font-extrabold">
          <span className="zip-side zip-right absolute" />
          <span className="zip-side zip-left absolute" />
          {[
            { half: right, to: 1, place: "left-[calc(50%+var(--hole))]" },
            { half: left, to: -1, place: "right-[calc(50%+var(--hole))]" },
          ].map(({ half, to, place }) => (
            <span key={to} data-half className={cn("zip-word absolute whitespace-nowrap", place, wordRtl && "[direction:rtl]")} style={{ fontSize: size, ["--to" as string]: to }}>{half}</span>
          ))}
        </div>
        <h1 className="sr-only">{word}</h1>
        <button type="button" aria-label={word} inert={open} onClick={tap} className={cn("absolute inset-0 cursor-pointer", open && "pointer-events-none")} />
        <div ref={carrier} aria-hidden="true" onClick={tap} className="zip-carrier absolute top-0 cursor-grab active:cursor-grabbing">
          {PARTS.map(({ name, x, y, w, size: [width, height] }) => (
            // eslint-disable-next-line @next/next/no-img-element -- three small cut-outs that move as one, already at their size
            <img
              key={name}
              ref={name === "pull" ? pull : undefined}
              src={`${PHOTOS}/zip-${name}.webp`}
              alt=""
              width={width}
              height={height}
              draggable={false}
              className={cn("pointer-events-none absolute h-auto", name === "pull" && "zip-pull", name !== "bridge" && "drop-shadow-[5px_6px_5px_rgb(70_40_0/.45)]")}
              style={{ ["--x" as string]: x, ["--y" as string]: y, ["--w" as string]: w }}
            />
          ))}
        </div>
        {added && !open && (
          <StoreLink href="/cart" className={cn("zip-new absolute bottom-7 left-1/2 flex min-h-14 -translate-x-1/2 items-center whitespace-nowrap rounded-[1.1rem] bg-[#fff6d9] px-7 text-lg font-bold text-[#2a1a02] shadow-[0_8px_20px_rgb(70_40_0/.4)] lg:bottom-12 lg:min-h-16 lg:px-10 lg:text-xl", PRESSABLE)}>
            {say(locale, "صارت بالسلة، شوفها", "In your cart, see it")}
          </StoreLink>
        )}
      </div>
    </section>
  );
}
