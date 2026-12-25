"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, type SlimProduct } from "../../t3/shared";
import { largestType } from "../type-size";
import { rideAlong, type Ride } from "./riding";
import { BIKE, GLOW, LEAN, LIME, PHOTOS, TAR } from "./street";

// Everything is placed from the bike's foot: the wall meets the ground a
// little above it, and what hangs on the wall ends where the bike begins.
const TALL = `var(--bike)*${BIKE.tall.toFixed(3)}`;
const CSS = `
.hold-ride{height:min(calc(100svh - 2.25rem),max(47rem,112vw));min-height:30rem}
.ride-stage{container-type:size;--bike:min(92cqw,52cqh);--foot:clamp(5.5rem,17cqh,7.4rem);--rest:50%;--across:88cqw}
.ride-stage{--ground:calc(var(--foot) + var(--bike)*${BIKE.ground.toFixed(4)})}
.ride-stage{--free:calc(100cqh - var(--foot) - ${TALL} - 4.9rem);--poster:min(74cqw,(var(--free) - 4.6rem)*1.333)}
.ride-stop{--words:calc(var(--free) - 3rem);top:4.4rem;bottom:calc(var(--foot) + ${TALL} + .5rem);left:var(--rest);margin-left:-50cqw;width:100cqw}
.ride-hold{height:clamp(3.8rem,11.5cqh,4.75rem);bottom:clamp(.75rem,2.4cqh,1.25rem)}
@media (min-width:1024px){
.hold-ride{height:min(calc(100svh - 2.25rem),62rem)}
.ride-stage{--bike:min(45cqw,84cqh);--foot:7cqh;--rest:72.5%;--across:46cqw;--free:calc(100cqh - var(--ground) - 7.5rem);--poster:min(40cqw,(var(--free) - 5.5rem)*1.333)}
.ride-stop{--words:calc(var(--free) - 4.6rem);top:6.5rem;bottom:calc(var(--ground) + 1rem)}
.ride-hold{height:5.2rem;bottom:calc(var(--ground)/2 - 2.6rem)}
}
/* A low phone window has room for the big words alone. */
@container (max-width:1023px) and (max-height:35rem){.ride-line{display:none}.ride-stop{--words:var(--free)}}
.ride-poster{container-type:inline-size}
@container (max-width:13rem){.ride-go{display:none}}
.ride-hold{touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.ride-hold[data-waits]{animation:ride-nudge 3.4s 1.8s cubic-bezier(.3,0,.2,1) infinite}
@keyframes ride-nudge{0%,72%,100%{transform:none}80%{transform:translateX(9px)}88%{transform:translateX(-3px)}}
@media (prefers-reduced-motion:reduce){.ride-hold[data-waits]{animation:none}}
`;

export function HoldRideClient({
  heading,
  line,
  label,
  products,
  locale,
}: {
  heading: string;
  line: string;
  label: string;
  products: SlimProduct[];
  locale: LocaleCode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const palms = useRef<HTMLDivElement>(null);
  const bike = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const ride = useRef<Ride | null>(null);
  /** Moving, held or rolling on. */
  const [rolling, setRolling] = useState(false);
  const [at, setAt] = useState(0);
  const [tried, setTried] = useState(false);
  const rtl = readsRtl(locale);
  // With nothing to sell yet the wall still goes by: the words come round again.
  const stops: (SlimProduct | null)[] = products.length > 0 ? [null, ...products] : [null, null];

  useEffect(() => {
    const el = stage.current;
    if (!el || !palms.current || !bike.current || !counter.current) return;
    const all = (what: string) => [...el.querySelectorAll<HTMLElement>(what)];
    const made = rideAlong(
      { stage: el, palms: palms.current, stops: all("[data-stop]"), bike: bike.current, wheels: all("[data-wheel]"), blurs: all("[data-blur]"), counter: counter.current },
      (stop) => {
        setAt(stop);
        setRolling(false);
      },
    );
    ride.current = made;
    return () => made.free();
  }, [products.length]);

  const press = () => {
    setTried(true);
    setRolling(true);
    ride.current?.hold();
  };
  const letGo = () => ride.current?.release();
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press();
  };
  const isPress = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";

  return (
    <section data-hold-ride="" className="hold-ride relative overflow-hidden" style={{ backgroundColor: LIME, color: TAR }}>
      <style href="bk-hold-ride" precedence="bk-sections">{CSS}</style>
      <div ref={stage} className="ride-stage absolute inset-0">
        <div className="absolute inset-x-0 top-0 bottom-[calc(var(--ground)-1px)] overflow-hidden bg-[length:100%_100%]" style={{ backgroundImage: `url(${PHOTOS}/wall.webp)` }}>
          <div ref={palms} aria-hidden="true" className="absolute inset-y-0 left-0 w-[calc(100%+203cqh)] bg-[length:auto_100%] bg-repeat-x opacity-60" style={{ backgroundImage: `url(${PHOTOS}/palms.webp)` }} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[var(--ground)] bg-[length:100%_100%]" style={{ backgroundImage: `url(${PHOTOS}/floor.webp)` }} />

        {stops.map((p, i) => (
          <div key={p ? p.id : `words-${i}`} data-stop="" inert={at !== i || rolling} className="ride-stop absolute flex flex-col items-center justify-end lg:justify-center" style={{ transform: `translate3d(${i * 100}cqw,0,0)` }}>
            {p ? (
              <Poster product={p} locale={locale} near={i < 2} />
            ) : (
              <div className={cn("flex h-full w-[var(--across)] flex-col justify-center", rtl ? "items-end text-right" : "items-start text-left")}>
                {i === 0 ? <h1 className={cn("mb-[.24em] font-bk-display font-black leading-[1.16]", LEAN, rtl ? "origin-top-right [direction:rtl]" : "origin-bottom-left")} style={{ fontSize: `min(11rem, ${largestType(heading, { wide: "var(--across)", high: "var(--words)", leading: 1.16, stretch: rtl ? 1.2 : 1.34 })})` }}>{heading}</h1> : <p aria-hidden="true" className={cn("font-bk-display text-7xl font-black", LEAN)}>{heading}</p>}
                {line && <p className="ride-line text-lg font-semibold lg:text-2xl">{line}</p>}
              </div>
            )}
          </div>
        ))}

        <div className="pointer-events-none absolute bottom-[var(--foot)] left-1/2 aspect-[1935/1127] w-[var(--bike)] -translate-x-1/2 lg:left-[5%] lg:translate-x-0">
          <Image src={`${PHOTOS}/bike-shadow.webp`} alt="" width={900} height={117} sizes="(min-width:1024px) 52vw, 104vw" className="absolute left-[-11.63%] top-[76.66%] h-[25.4%] w-[113.7%] max-w-none" />
          <div ref={bike} className="absolute inset-0 origin-[19.5%_99%]">
            {[BIKE.rear, BIKE.front].map(([x, y]) => (
              <span key={x} className="absolute block aspect-square" style={{ width: `${BIKE.wheel * 100}%`, left: `${(x - BIKE.wheel / 2) * 100}%`, top: `calc(${y * 100}% - var(--bike)*${BIKE.wheel / 2})` }}>
                <span data-wheel="" className="absolute inset-0 block will-change-transform">
                  <Image src={`${PHOTOS}/wheel.webp`} alt="" fill sizes="(min-width:1024px) 18vw, 37vw" priority />
                </span>
                <span data-blur="" className="absolute inset-0 block opacity-0">
                  <Image src={`${PHOTOS}/wheel-fast.webp`} alt="" fill sizes="(min-width:1024px) 18vw, 37vw" loading="eager" />
                </span>
              </span>
            ))}
            <Image src={`${PHOTOS}/bike.webp`} alt="" fill sizes="(min-width:1024px) 45vw, 92vw" priority />
          </div>
        </div>

        <button
          type="button"
          onPointerDown={down}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onLostPointerCapture={letGo}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (!isPress(e)) return;
            e.preventDefault();
            if (!e.repeat) press();
          }}
          onKeyUp={(e) => isPress(e) && letGo()}
          onBlur={letGo}
          data-waits={tried ? undefined : ""}
          aria-label={say(locale, `${label}: خليك دايس حتى تمشي وتشوف المنتجات`, `${label}: keep holding to ride past the products`)}
          className="ride-hold absolute left-1/2 -ml-[min(41cqw,10.5rem)] flex w-[min(82cqw,21rem)] items-center justify-center rounded-full font-bk-display text-[1.9rem] font-black lg:left-[72.5%] lg:-ml-[11.5rem] lg:w-[23rem] lg:text-[2.2rem]"
          style={{ backgroundColor: TAR, color: GLOW }}
        >
          {/* The arrow points where the bike goes, in every language. */}
          <span className={cn("flex items-center gap-3 transition-opacity duration-200", LEAN, rolling && "opacity-0")}>
            {tried ? say(locale, "دوس بعد", "Again") : label}
            <MaterialIcon name="arrow_forward" className="text-[1.1em]" />
          </span>
          <span className={cn("absolute inset-0 flex items-center justify-center gap-2 tabular-nums transition-opacity duration-200", LEAN, rtl && "flex-row-reverse", !rolling && "opacity-0")}>
            <span ref={counter} className="min-w-[2ch] text-center text-[1.5em] leading-none">0</span>
            <span className="text-[.62em] opacity-80">{say(locale, "كم/س", "km/h")}</span>
          </span>
        </button>
      </div>
    </section>
  );
}

/** A product pasted on the wall, its name and price painted under it. */
function Poster({ product: p, locale, near }: { product: SlimProduct; locale: LocaleCode; near: boolean }) {
  const rtl = readsRtl(locale);
  return (
    <StoreLink href={p.href} className={cn("ride-poster group block w-[var(--poster)]", rtl ? "text-right" : "text-left", PRESSABLE)}>
      <span className="relative block aspect-[4/3] overflow-hidden bg-[#aebd05] shadow-[0_14px_30px_-8px_rgb(40_48_0/.55)]">
        {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 40vw, 74vw" priority={near} className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />}
      </span>
      <span className={cn("mt-3 flex items-start justify-between gap-4 lg:mt-5", rtl && "flex-row-reverse")}>
        <span className="min-w-0">
          <span className="line-clamp-1 text-[clamp(1rem,5.4cqw,1.5rem)] font-bold leading-snug">{p.name}</span>
          <LookPrice product={{ price: p.price, compare_at_price: p.compare }} locale={locale} className={cn("font-bk-display text-[clamp(1.5rem,10.4cqw,3.2rem)] font-black leading-tight", LEAN)} />
        </span>
        <span className="ride-go mt-1 flex aspect-square w-[clamp(2.75rem,14cqw,4rem)] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: TAR, color: GLOW }}>
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-[clamp(1.25rem,7cqw,1.9rem)]" />
        </span>
      </span>
    </StoreLink>
  );
}
