"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { lineCarriesClips } from "../../../helpers/clip-connection";
import { WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, spelledRtl, type SlimProduct } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { tell } from "../tell";
import { PALM, hangSheer, type Sheer } from "./sheer";
import { inkOn } from "./silk";

const PHOTOS = "/example-products/looks/t7_shal";
const ARM = { w: 564, h: 1487 };
/** Words as large as the longest of them lets all stand on their cloths. */
const SAY = { wide: "calc(var(--wide)*.84)", high: "5.2rem", leading: 1.5 };

/** On a phone one cloth hangs in the middle and the next peeps in beside it;
 *  on a computer they all hang in view. The drawing reads these same boxes. */
const CSS = `
.sheer{--tall:clamp(35.25rem,calc(100svh - 1.75rem),47.25rem);height:var(--tall);--line:8.75rem;--wide:min(72vw,22rem);--pitch:min(83vw,26rem);--long:calc(var(--tall) - 21.75rem);--arm:calc(var(--tall) - var(--line) - 7.65rem);--title-wide:88vw;--title-high:6.25rem}
.sheer-cloth,.sheer-buy{--from:calc(var(--i)*var(--dir)*var(--pitch))}
.sheer-cloths{transform:translateX(calc(var(--on)*var(--dir)*var(--pitch)*-1));transition:transform .7s cubic-bezier(.3,1.2,.4,1)}
.sheer-cloth{position:absolute;top:var(--line);width:var(--wide);height:var(--long);left:calc(50% - var(--wide)/2 + var(--from))}
.sheer-arm{height:var(--arm);width:calc(var(--arm)*${(ARM.w / ARM.h).toFixed(4)});bottom:-.25rem;left:calc(50% - var(--arm)*${((ARM.w / ARM.h) * PALM).toFixed(4)})}
@media (min-width:1024px){
.sheer{--tall:clamp(39.5rem,calc(100svh - 1.5rem),53.5rem);--line:12.5rem;--pitch:min(calc(94vw/var(--n)),25rem);--wide:calc(var(--pitch)*.86);--long:calc(var(--tall) - 23.25rem);--arm:calc(var(--tall) - var(--line) - 8.4rem);--title-wide:58vw;--title-high:9rem}
.sheer-cloth,.sheer-buy{--from:calc((var(--i) - (var(--n) - 1)/2)*var(--dir)*var(--pitch))}
.sheer-cloths{transform:none}
.sheer-buy{position:absolute;bottom:0;left:calc(50% - var(--wide)/2 + var(--from));width:var(--wide)}
}
`;

export interface Fabric {
  name: string;
  hex: string;
  /** 0 to 100. */
  shows: number;
  /** «يشف», «شوية» or «ما يشف». */
  answer: string;
  product: SlimProduct | null;
}

export function FabricSheerClient({ heading, fabrics, start, ask, locale }: { heading: string; fabrics: Fabric[]; start: number; ask: { href: string; label: string } | null; locale: LocaleCode }) {
  const [on, setOn] = useState(start);
  const [ready, setReady] = useState(false);
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const line = useRef<Sheer | null>(null);
  const touched = useRef(false);
  const finger = useRef<{ x: number; at: number; t: number; fast: number; far: number } | null>(null);
  const rtl = readsRtl(locale);
  /** How wide this look's letters run beside the measured ones. */
  const run = (text: string) => (/\p{Script=Arabic}/u.test(text) ? (locale === "ku" ? 1 : 1.33) : 1.29);
  const longest = fabrics.reduce((most, f) => (f.answer.length > most.length ? f.answer : most), "");

  const first = useRef({ fabrics, start });
  useEffect(() => {
    const [el, box] = [canvas.current, section.current];
    const photo = box?.querySelector("img");
    if (!el || !box || !photo) return;
    const { fabrics: all, start: from } = first.current;
    const left = new AbortController();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timers: ReturnType<typeof setTimeout>[] = [];

    // Drawn a little before it is reached, and set going once it is in view.
    const near = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting) return;
        near.disconnect();
        if (!lineCarriesClips() && navigator.hardwareConcurrency <= 2) return;
        hangSheer(el, { section: box, photo, cloths: all.map((f) => ({ hex: f.hex, shows: f.shows / 100 })), photos: PHOTOS, start: from, calm, onCloth: setOn, left: left.signal }).then(
          (made) => {
            if (left.signal.aborted) return made?.free();
            if (!made) return;
            line.current = made;
            setReady(true);
            view.observe(box);
          },
          // A picture never came: the page works without it.
          () => undefined,
        );
      },
      { rootMargin: "60% 0px" },
    );
    // It shows by itself what a finger can do: the cloth comes over the hand,
    // then the next one.
    const view = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting) return;
        view.disconnect();
        if (calm) return;
        const wide = window.matchMedia("(min-width:1024px)").matches;
        const order = wide ? [...all.keys()].filter((i) => i !== from) : [from + 1 < all.length ? from + 1 : from - 1].filter((i) => i >= 0 && i < all.length);
        const steps: [number, number][] = [[450, from], ...order.map((i, k): [number, number] => [(wide ? 1500 : 2600) + k * 1100, i])];
        if (wide) steps.push([1500 + order.length * 1100, from]);
        timers = steps.map(([t, i]) => setTimeout(() => !touched.current && line.current?.go(i), t));
      },
      { threshold: 0.55 },
    );
    near.observe(box);
    const resized = new ResizeObserver(() => line.current?.fit());
    resized.observe(box);
    return () => {
      left.abort();
      near.disconnect();
      view.disconnect();
      resized.disconnect();
      timers.forEach(clearTimeout);
      line.current?.free();
      line.current = null;
    };
  }, []);

  const bring = (i: number) => {
    touched.current = true;
    setOn(i);
    line.current?.go(i);
  };
  const press = (e: PointerEvent<HTMLDivElement>) => {
    touched.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { x: e.clientX, at: e.clientX, t: e.timeStamp, fast: 0, far: 0 };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f) {
      if (e.pointerType !== "mouse") return;
      touched.current = true;
      return line.current?.point(e.clientX - e.currentTarget.getBoundingClientRect().left);
    }
    const dt = (e.timeStamp - f.t) / 1000;
    if (dt > 0) f.fast = f.fast * 0.6 + ((e.clientX - f.at) / dt) * 0.4;
    f.at = e.clientX;
    f.t = e.timeStamp;
    f.far = Math.max(f.far, Math.abs(e.clientX - f.x));
    if (f.far > 4) line.current?.pull(e.clientX - f.x);
  };
  const up = (e: PointerEvent<HTMLDivElement>, taken = false) => {
    const f = finger.current;
    finger.current = null;
    if (!f) return;
    if (f.far > 4) {
      line.current?.drop(e.timeStamp - f.t > 90 ? 0 : f.fast);
      // Without the drawing, a swipe brings the next cloth.
      if (!line.current && Math.abs(e.clientX - f.x) > 40) bring(Math.max(0, Math.min(fabrics.length - 1, on + (e.clientX < f.x === !rtl ? 1 : -1))));
      return;
    }
    if (taken) return;
    // A touch on a cloth brings the two together.
    const boxes = [...(section.current?.querySelectorAll("[data-cloth]") ?? [])];
    const wide = window.matchMedia("(min-width:1024px)").matches;
    if (wide) line.current?.point(e.clientX - e.currentTarget.getBoundingClientRect().left);
    else if (fabrics.length > 1) bring((on + 1) % boxes.length);
  };

  return (
    <section
      ref={section}
      data-fabric-sheer=""
      className="sheer relative overflow-hidden bg-[#dcc8e6] text-[#23083f]"
      style={{ ["--n" as string]: fabrics.length, ["--on" as string]: on, ["--dir" as string]: rtl ? -1 : 1 } as CSSProperties}
    >
      <style href="bk-fabric-sheer" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/wall.webp`} wide={`${PHOTOS}/wall-wide.webp`} />
      <Image data-arm="" src={`${PHOTOS}/arm.webp`} alt="" width={ARM.w} height={ARM.h} sizes="16rem" draggable={false} className="sheer-arm absolute max-w-none" />
      <ul className="sheer-cloths absolute inset-0">
        {fabrics.map((f, i) => (
          <li key={i} data-cloth="" className="sheer-cloth flex flex-col items-center text-center" style={{ ["--i" as string]: i, color: inkOn(f.hex) } as CSSProperties}>
            {!ready && <span aria-hidden="true" className="absolute inset-0 bg-cover bg-blend-multiply" style={{ backgroundColor: f.hex, backgroundImage: `url(${PHOTOS}/weave.webp)`, opacity: 1 - (f.shows / 100) * 0.7 }} />}
            <span data-line="" className={cn("relative mt-[14%] whitespace-nowrap text-xl font-bold leading-none lg:text-2xl", ready && "opacity-0")}>
              {f.name}
            </span>
            <span data-line="" className={cn("relative whitespace-nowrap font-bk-display font-bold leading-[1.5]", ready && "opacity-0")} style={{ fontSize: largestType(longest, { ...SAY, stretch: run(longest) }) }}>
              {f.answer}
            </span>
          </li>
        ))}
      </ul>
      <canvas ref={canvas} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-500", !ready && "opacity-0")} />
      <h2
        className={cn("pointer-events-none absolute inset-x-0 top-3 px-[6vw] font-bk-display font-bold leading-[1.45] lg:top-4 lg:px-[4vw]", rtl ? "text-right" : "text-left")}
        style={{ fontSize: largestType(heading, { wide: "var(--title-wide)", high: "var(--title-high)", leading: 1.45, stretch: run(heading) }), direction: spelledRtl(heading) ? "rtl" : "ltr" }}
      >
        {heading}
      </h2>
      <div aria-hidden="true" onPointerDown={press} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)} className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing" />
      <div className="pointer-events-none absolute inset-x-0 bottom-10 flex flex-col items-center gap-3 px-4 lg:bottom-[3.75rem] lg:px-0">
        <div role="group" aria-label={tell(locale, "الأقمشة", "Fabrics", "قوماشەکان")} className={cn("pointer-events-auto flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-[#fbf7ff] p-1.5 [scrollbar-width:none] lg:hidden", rtl && "flex-row-reverse")}>
          {fabrics.map((f, i) => (
            <button key={i} type="button" aria-pressed={i === on} onClick={() => bring(i)} className={cn("h-11 shrink-0 rounded-full px-4 text-base font-bold transition-colors duration-300", i === on ? "bg-bk-primary text-bk-on-primary" : "text-[#2b0c4d]")}>
              {f.name}
            </button>
          ))}
        </div>
        {fabrics.map(
          (f, i) =>
            f.product && (
              <StoreLink
                key={i}
                href={f.product.href}
                className={cn(
                  "sheer-buy pointer-events-auto flex w-[min(100%,24rem)] items-center gap-3 rounded-[1.6rem] bg-[#fbf7ff] p-2 text-[#2b0c4d]",
                  i !== on && "max-lg:hidden",
                  rtl && "flex-row-reverse text-right",
                  PRESSABLE,
                )}
                style={{ ["--i" as string]: i } as CSSProperties}
              >
                <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[1.15rem] bg-bk-surface-alt">{f.product.image && <FillPhoto src={f.product.image} sizes="64px" />}</span>
                <span className="min-w-0 flex-1 px-1">
                  <span className={cn("block truncate font-semibold leading-snug", rtl && "[direction:rtl]")}>{f.product.name}</span>
                  <LookPrice product={{ price: f.product.price, compare_at_price: f.product.compare }} locale={locale} className="font-bk-display text-lg font-bold leading-[1.6]" />
                </span>
              </StoreLink>
            ),
        )}
        {ask && (
          <a href={ask.href} target="_blank" rel="noopener noreferrer" className={cn("pointer-events-auto inline-flex h-14 items-center gap-2 rounded-full bg-bk-primary px-7 text-lg font-bold text-bk-on-primary", rtl && "flex-row-reverse", PRESSABLE)}>
            <WhatsAppIcon className="h-5 w-5 shrink-0" shadow={false} />
            {ask.label}
          </a>
        )}
      </div>
    </section>
  );
}
