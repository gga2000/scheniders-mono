"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readingTextClass, readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { holdable } from "../drag";
import { loadPhoto, quiet } from "../gl";
import { drawingIn, useWide } from "../stage";
import { EnamelStyle } from "./enamel";
import { lidOnPot, type Lid } from "./lid";
import { steamOver } from "./steam";

const PHOTOS = "/example-products/looks/t9_jidir";

export interface Dish {
  name: string;
  image: string;
  /** What the shop has to cook it with. */
  product: SlimProduct | null;
}

/** Where things are on the two photographs, as parts of their width and
 *  height: the pot's mouth, where the lid floats, and where a dish starts and
 *  ends (its top edge). */
const PLACES = {
  tall: { mouth: [0.4945, 0.622, 0.262, 0.033], off: [0.235, -0.29, 17], half: 0.27, dish: [0.66, 0.325] },
  wide: { mouth: [0.2677, 0.5755, 0.1323, 0.0365], off: [0.14, -0.29, 14], half: 0.14, dish: [0.6, 0.1] },
} as const;

/** The shapes a dish is seen through: all of the scene over the pot, down to
 *  the front of its rim. */
const RIMS = {
  tall: "M0-.5H1V.622H.757C.74.6435.62.6555.4945.6555S.25.6435.231.622H0Z",
  wide: "M0-.5H1V.579H.3966C.385.594.33.612.2686.612S.152.594.14.579H0Z",
};

const CSS = `
.pot-top{--h:clamp(33rem,calc(100svh - 2.25rem),52rem);height:var(--h)}
.pot-stage{width:max(100vw,calc(var(--h)/1.5));aspect-ratio:1080/1924}
.pot-lid{left:21.875%;top:52.778%;width:54.948%;aspect-ratio:618/267;background:url(${PHOTOS}/lid.webp) 50%/100% 100% no-repeat;transform-origin:50% 12%}
.pot-grip{left:14%;top:52%;width:72%;height:26%}
.pot-seen{clip-path:url(#pot-rim)}
.pot-dish{left:49.3%;width:58%;top:66%}
.pot-word{transition:opacity 260ms}
.pot-in{animation:pot-in 460ms cubic-bezier(.2,.8,.3,1) both}
@keyframes pot-in{from{opacity:0;transform:translateY(16px)}}
@media (min-width:1024px){
.pot-top{--h:clamp(36rem,calc(100svh - 2.25rem),62rem)}
.pot-stage{width:max(100vw,calc(var(--h)*1.781));aspect-ratio:2000/1123}
.pot-lid{left:12.902%;top:43.099%;width:27.778%;aspect-ratio:640/246;background-image:url(${PHOTOS}/lid-wide.webp)}
.pot-grip{left:10%;top:42%;width:35%;height:37%}
.pot-seen{clip-path:url(#pot-rim-wide)}
.pot-dish{left:26.7%;width:27.5%;top:60%}
}
@media (prefers-reduced-motion:reduce){.pot-in{animation:none}.pot-word{transition:none}}
`;

export function PotLidClient({
  heading,
  needs,
  lift,
  another,
  dishes,
  shop,
  locale,
}: {
  heading: string;
  needs: string;
  lift: string;
  another: string;
  dishes: Dish[];
  shop: { label: string; href: string } | null;
  locale: LocaleCode;
}) {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const wide = useWide();
  const stage = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const lid = useRef<Lid | null>(null);
  const nextUp = useRef(false);
  /** Whether the lid is off, for a drawing that comes after it was lifted. */
  const lifted = useRef(false);
  const carriedAt = useRef(0);
  const rtl = readsRtl(locale);
  const dish = dishes[at % dishes.length];
  const after = dishes[(at + 1) % dishes.length];

  useEffect(() => {
    const host = place.current;
    const top = cover.current;
    const pot = grip.current;
    const served = plate.current;
    const whole = stage.current;
    if (!host || !top || !pot || !served || !whole) return;
    const spots = PLACES[wide ? "wide" : "tall"];

    // The dish comes up as far as the lid has gone.
    const raise = (off: number) => {
      const t = Math.max(0, (off - 0.12) / 0.88);
      const e = t * t * (3 - 2 * t);
      const [from, to] = spots.dish;
      served.style.transform = `translate3d(-50%,${((to - from) * e * whole.clientHeight).toFixed(1)}px,0) scale(${(0.72 + e * 0.28).toFixed(3)})`;
      served.style.visibility = e > 0 ? "visible" : "hidden";
      whole.parentElement?.style.setProperty("--open", String(Math.min(1, e * 1.6)));
    };
    const settled = (off: boolean) => {
      lifted.current = off;
      setOpen(off);
      if (off || !nextUp.current) return;
      nextUp.current = false;
      setAt((i) => i + 1);
      window.setTimeout(() => lid.current?.lift(), 220);
    };

    // Until the drawing is there, and on a phone that cannot draw it.
    const still = (): Lid => {
      const show = (off: boolean) => {
        const [x, y, turn] = spots.off;
        top.style.transition = served.style.transition = quiet() ? "" : "transform 480ms cubic-bezier(.2,.9,.3,1)";
        top.style.transform = off ? `translate(${x * whole.clientWidth}px,${y * whole.clientHeight}px) rotate(${turn}deg)` : "";
        raise(off ? 1 : 0);
        settled(off);
      };
      return { grab: () => undefined, carry: () => undefined, drop: () => undefined, lift: () => show(true), shut: () => show(false), free: () => undefined };
    };

    let from = { x: 0, y: 0 };
    const hold = (when: () => boolean) => ({
      take: (x: number, y: number) => {
        if (!lid.current || !when()) return false;
        from = { x, y };
        setTouched(true);
        lid.current.grab();
        return true;
      },
      move: (x: number, y: number) => {
        if (Math.hypot(x - from.x, y - from.y) > 5) carriedAt.current = performance.now();
        lid.current?.carry(x - from.x, y - from.y);
      },
      drop: () => lid.current?.drop(),
    });
    const off = [holdable(pot, "up", hold(() => whole.dataset.open !== "true")), holdable(top, "any", hold(() => true))];
    const stop = quiet()
      ? null
      : drawingIn(
          host,
          async (canvas, { w, h }) => {
            const puff = await loadPhoto(`${PHOTOS}/puff.webp`);
            const [x, y, rx, ry] = spots.mouth;
            const steam = steamOver(canvas, puff, { w, h }, { x: x * w, y: y * h, rx: rx * w, ry: ry * h }, 0.75);
            const [ox, oy, turn] = spots.off;
            top.style.transition = served.style.transition = "";
            const made = lidOnPot(top, steam, { off: { x: ox * w, y: oy * h, turn }, half: spots.half * w }, raise, settled, lifted.current);
            return {
              made,
              free() {
                made.free();
                steam?.free();
              },
            };
          },
          (drawn) => {
            lid.current = drawn?.made ?? still();
          },
        );
    lid.current = still();
    raise(0);
    return () => {
      stop?.();
      lid.current?.free();
      off.forEach((one) => one());
      top.style.transform = "";
      lifted.current = false;
      setOpen(false);
    };
  }, [wide]);

  const press = () => {
    setTouched(true);
    if (open) lid.current?.shut();
    else lid.current?.lift();
  };
  const swap = () => {
    nextUp.current = true;
    lid.current?.shut();
  };
  const tapped = () => {
    // A mouse that has just carried the lid lets go with a click as well.
    if (performance.now() - carriedAt.current > 80) press();
  };
  const size = (words: string) => ({ fontSize: largestType(words, { wide: "var(--wide)", high: "var(--high)", leading: 1.22, stretch: 1.04 }) });
  const beside = cn("lg:inset-x-auto lg:right-[4.5vw] lg:w-[47vw]", rtl ? "lg:text-right" : "lg:text-left");

  return (
    <section data-pot-lid={open ? "open" : "shut"} className="pot-top relative select-none overflow-hidden bg-[#0a3cb4] text-[#f4f7ff]">
      <EnamelStyle />
      <style href="bk-pot-lid" precedence="bk-sections">{CSS}</style>
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <clipPath id="pot-rim" clipPathUnits="objectBoundingBox"><path d={RIMS.tall} /></clipPath>
        <clipPath id="pot-rim-wide" clipPathUnits="objectBoundingBox"><path d={RIMS.wide} /></clipPath>
      </svg>
      <div ref={stage} data-open={open} className="pot-stage absolute bottom-0 left-1/2 -translate-x-1/2">
        <ScenePhoto src={`${PHOTOS}/pot-open.webp`} wide={`${PHOTOS}/pot-open-wide.webp`} priority />
        <div aria-hidden="true" className="pot-seen pointer-events-none absolute inset-0">
          <div ref={plate} className="pot-dish invisible absolute aspect-square overflow-hidden rounded-full shadow-[0_18px_40px_rgb(0_10_60/.5)]">
            {/* The next one waits under it, so it is never fetched late. */}
            {touched && after !== dish && <FillPhoto key={after.image} src={after.image} sizes="(min-width:1024px) 28vw, 74vw" className="scale-[1.02]" />}
            <FillPhoto key={dish.image} src={dish.image} sizes="(min-width:1024px) 28vw, 74vw" className="scale-[1.02]" />
          </div>
        </div>
        <div ref={place} aria-hidden="true" className="pointer-events-none absolute inset-0" />
        <div ref={grip} aria-hidden="true" onClick={tapped} className="pot-grip absolute cursor-pointer" />
        <div ref={cover} aria-hidden="true" onClick={tapped} className="pot-lid absolute cursor-grab active:cursor-grabbing" />
      </div>

      <h1
        className={cn("pot-word pointer-events-none absolute inset-x-0 top-[5.5rem] text-balance px-5 text-center font-bk-display font-extrabold leading-[1.22] opacity-[calc(1-var(--open,0))] [--high:calc(var(--h)*.439-8rem)] [--wide:86vw] lg:top-[19%] lg:px-0 lg:[--high:calc(var(--h)*.65-8rem)] lg:[--wide:46vw]", beside)}
        style={size(heading)}
      >
        {heading}
      </h1>

      <div className={cn("pointer-events-none absolute inset-x-0 bottom-6 flex flex-col items-center px-4 lg:bottom-auto lg:top-[19%] lg:px-0", beside, rtl ? "lg:items-end" : "lg:items-start")}>
        {open && (
          <div key={at} className={cn("pot-in pointer-events-auto grid w-full max-w-[24rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 lg:w-auto lg:max-w-none lg:grid-cols-[auto_minmax(6rem,1fr)] lg:gap-x-5 lg:gap-y-7", rtl && "[direction:rtl]")}>
            <p className="min-w-0 text-balance font-bk-display font-extrabold leading-[1.22] [--high:4.6rem] [--wide:66vw] lg:col-span-2 lg:[--high:34svh] lg:[--wide:40vw]" style={size(dish.name)}>{dish.name}</p>
            {dishes.length > 1 && (
              <button type="button" onClick={swap} aria-label={another} className={cn("enamel enamel-white flex h-14 w-14 items-center justify-center lg:order-last lg:h-full lg:w-24 lg:justify-self-start", PRESSABLE)}>
                <MaterialIcon name="cached" className="text-3xl lg:text-5xl" />
              </button>
            )}
            {dish.product ? (
              <StoreLink href={dish.product.href} className={cn("enamel enamel-white col-span-2 flex items-center gap-3.5 p-3 text-start !text-[#081b5c] lg:col-span-1 lg:w-[25rem] lg:gap-5 lg:p-4", PRESSABLE)}>
                <span className="relative block h-16 w-16 shrink-0 overflow-hidden rounded-[.5rem] bg-[#d3dffa] lg:h-24 lg:w-24">
                  {dish.product.image && <FillPhoto src={dish.product.image} sizes="96px" />}
                </span>
                <span className="min-w-0 flex-1">
                  {needs && <span className="block text-sm font-semibold lg:text-base">{needs}</span>}
                  <span dir="auto" className={cn("line-clamp-1 text-lg font-bold leading-snug lg:text-2xl", readingTextClass(locale))}>{dish.product.name}</span>
                  <LookPrice product={{ price: dish.product.price, compare_at_price: dish.product.compare }} locale={locale} className="font-bk-display text-lg font-extrabold leading-snug lg:text-2xl" />
                </span>
                <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="shrink-0 px-1 text-3xl text-[#0b3fc0]" />
              </StoreLink>
            ) : (
              shop && (
                <StoreLink href={shop.href} className={cn("enamel enamel-white col-span-2 flex min-h-16 items-center justify-center gap-3 px-7 text-xl font-bold lg:col-span-1 lg:min-h-24 lg:px-12 lg:text-2xl", PRESSABLE)}>
                  {shop.label}
                  <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
                </StoreLink>
              )
            )}
          </div>
        )}
      </div>
      {!open && (
        <div className={cn("absolute inset-x-0 bottom-9 flex justify-center lg:bottom-[16%]", rtl ? "lg:right-[4.5vw] lg:justify-end" : "lg:left-[48.5vw] lg:justify-start")}>
          <button type="button" onClick={press} className={cn("enamel enamel-white min-h-16 px-9 text-xl font-bold lg:min-h-20 lg:px-14 lg:text-2xl", PRESSABLE)}>
            {lift}
          </button>
        </div>
      )}
    </section>
  );
}
