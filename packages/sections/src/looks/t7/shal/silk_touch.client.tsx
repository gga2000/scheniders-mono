"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { lineCarriesClips } from "../../../helpers/clip-connection";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { ScenePhoto } from "../../t3/shared";
import { largestType } from "../../t6/type-size";
import { tell } from "../tell";
import { OWN, PALE, inkOn, movingSilk, type End, type Silk } from "./silk";

const PHOTOS = "/example-products/looks/t7_shal";
const ENDS: End[] = ["left", "right"];

/** A sample cut with pinking shears, teeth above and below. */
const PINKED = "conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg) top/8px 51% repeat-x,conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) bottom/8px 51% repeat-x";
const CSS = `
.silk-room{--tall:clamp(33rem,calc(100svh - var(--above,2.25rem)),62rem);height:var(--tall)}
.silk-word{--wide:88vw;--high:calc(var(--tall)*.3)}
.sample{-webkit-mask:${PINKED};mask:${PINKED};background-image:url(${PHOTOS}/swatch.webp);background-size:cover;background-blend-mode:multiply}
@media (min-width:1024px){.silk-room{--tall:clamp(34rem,calc(100svh - var(--above,2.25rem)),66rem)}.silk-word{--wide:60vw;--high:calc(var(--tall)*.52)}}
`;

interface Colour {
  label: string;
  hex: string;
  shop: { label: string; href: string } | null;
}

export function SilkTouchClient({ word, colours, locale }: { word: string; colours: Colour[]; locale: LocaleCode }) {
  const [on, setOn] = useState(0);
  const [ready, setReady] = useState(false);
  /** The colour each end of the top has by now, under the shop's name and menu. */
  const [top, setTop] = useState<Partial<Record<End, string>>>({});
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const silk = useRef<Silk | null>(null);
  const touched = useRef(false);
  const down = useRef<{ x: number; y: number; t: number; far: number } | null>(null);
  const mouse = useRef<{ x: number; y: number; t: number } | null>(null);
  const rtl = readsRtl(locale);
  const arabic = /\p{Script=Arabic}/u.test(word);
  const now = colours[Math.min(on, colours.length - 1)];

  const order = useRef({ on, colours });
  useEffect(() => {
    order.current = { on, colours };
  });

  useEffect(() => {
    const [el, box, words] = [canvas.current, section.current, title.current];
    const photo = box?.querySelector("img");
    if (!el || !box || !words || !photo) return;
    const left = new AbortController();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timers: ReturnType<typeof setTimeout>[] = [];
    let frame = 0;

    // It shows by itself, once and once more, what a finger can do: a hand
    // you cannot see draws across the silk, and a colour runs out behind it.
    const show = (made: Silk) => {
      const { width: w, height: h } = box.getBoundingClientRect();
      const from = performance.now();
      const path = (t: number) => ({ x: w * (0.7 - 0.36 * t), y: h * (0.44 + 0.12 * Math.sin(t * 5) + 0.05 * t) });
      let held = false;
      const go = (at: number) => {
        const t = Math.min(1, (at - from) / 1050);
        if (left.signal.aborted || touched.current) return held && !down.current ? made.leave() : undefined;
        const p = path(t * t * (3 - 2 * t));
        if (held) made.pull(p.x, p.y);
        else made.press(p.x, p.y);
        held = true;
        if (t < 1) frame = requestAnimationFrame(go);
        else {
          made.leave();
          const { on: i, colours: all } = order.current;
          if (all.length < 2) return;
          const next = (i + 1) % all.length;
          made.dye(all[next].hex, p.x, p.y);
          setOn(next);
        }
      };
      frame = requestAnimationFrame(go);
    };

    const see = new IntersectionObserver(([seen]) => {
      if (!seen.isIntersecting) return;
      see.disconnect();
      if (!lineCarriesClips() && navigator.hardwareConcurrency <= 2) return;
      movingSilk(el, { section: box, photo, title: words, hex: order.current.colours[order.current.on].hex, onTop: (end, hex) => setTop((t) => ({ ...t, [end]: hex })), left: left.signal }).then(
        (made) => {
          if (left.signal.aborted) return made?.free();
          if (!made) return;
          silk.current = made;
          const { on: i, colours: all } = order.current;
          setTop({ left: all[i].hex, right: all[i].hex });
          setReady(true);
          if (!calm) timers = [1100, 6400].map((t) => setTimeout(() => !touched.current && show(made), t));
        },
        // The photo never came: the page works without it.
        () => undefined,
      );
    });
    see.observe(box);
    const resized = new ResizeObserver(() => silk.current?.fit());
    resized.observe(box);
    return () => {
      left.abort();
      see.disconnect();
      resized.disconnect();
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
      silk.current?.free();
      silk.current = null;
    };
  }, []);

  const spot = (e: PointerEvent<HTMLElement>) => {
    const box = section.current?.getBoundingClientRect();
    return { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0), t: e.timeStamp };
  };
  const pour = (i: number, x: number, y: number) => {
    touched.current = true;
    silk.current?.dye(colours[i].hex, x, y);
    setOn(i);
  };

  const press = (e: PointerEvent<HTMLDivElement>) => {
    touched.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = spot(e);
    down.current = { ...p, far: 0 };
    silk.current?.press(p.x, p.y);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const p = spot(e);
    if (down.current) {
      down.current.far = Math.max(down.current.far, Math.hypot(p.x - down.current.x, p.y - down.current.y));
      return silk.current?.pull(p.x, p.y);
    }
    if (e.pointerType !== "mouse") return;
    const was = mouse.current;
    mouse.current = p;
    const dt = was ? (p.t - was.t) / 1000 : 0;
    if (was && dt > 0 && dt < 0.1) silk.current?.pass(p.x, p.y, (p.x - was.x) / dt, (p.y - was.y) / dt);
  };
  const up = (e: PointerEvent<HTMLDivElement>, taken = false) => {
    const from = down.current;
    down.current = null;
    if (!from) return;
    silk.current?.leave();
    // A touch, not a pull: the next colour runs out from it.
    if (!taken && from.far < 9 && e.timeStamp - from.t < 450 && colours.length > 1) pour((order.current.on + 1) % colours.length, from.x, from.y);
  };

  return (
    <section ref={section} data-silk-touch="" data-pale={ENDS.filter((end) => inkOn(top[end] ?? now.hex) === PALE).join(" ")} className="silk-room relative overflow-hidden" style={{ backgroundColor: now.hex }}>
      <style href="bk-silk-touch" precedence="bk-sections">{CSS}</style>
      <ScenePhoto src={`${PHOTOS}/cloth.webp`} wide={`${PHOTOS}/cloth-wide.webp`} priority className="lg:object-right" />
      <div aria-hidden="true" className={cn("absolute inset-0", ready && "invisible [transition:visibility_0s_.5s]")}>
        {now.hex !== OWN && <div className="absolute inset-0 mix-blend-color" style={{ backgroundColor: now.hex }} />}
        {inkOn(now.hex) === PALE && <div className="absolute inset-0 opacity-70 mix-blend-multiply" style={{ backgroundColor: now.hex }} />}
        <div className="absolute inset-x-0 top-0 h-28 opacity-80 lg:h-44" style={{ background: `linear-gradient(${now.hex} 50%,transparent)` }} />
      </div>
      <canvas ref={canvas} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-500", !ready && "opacity-0")} />
      <h1
        ref={title}
        className={cn("silk-word pointer-events-none absolute inset-x-0 bottom-[11.5rem] top-20 flex select-none flex-wrap content-center items-center justify-center gap-x-[.25em] px-[6vw] text-center font-bk-display font-bold leading-[1.45] transition-opacity duration-500 lg:bottom-24 lg:left-[33vw] lg:right-[3vw] lg:top-20 lg:px-0", ready && "opacity-0")}
        style={{ fontSize: largestType(word, { wide: "var(--wide)", high: "var(--high)", leading: 1.45, stretch: arabic ? (locale === "ku" ? 1 : 1.33) : 1.29 }), color: inkOn(now.hex), direction: arabic ? "rtl" : "ltr" } as CSSProperties}
      >
        {word.split(/\s+/).map((w, i) => (
          <span key={i} data-line="" className="whitespace-nowrap">
            {w}
          </span>
        ))}
      </h1>
      <div
        aria-hidden="true"
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={(e) => up(e)}
        onPointerCancel={(e) => up(e, true)}
        onPointerLeave={() => (mouse.current = null)}
        className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      />
      <div className={cn("pointer-events-none absolute inset-x-0 bottom-7 flex flex-col items-center gap-5 px-5 lg:bottom-12 lg:flex-row lg:justify-between lg:px-16", rtl && "lg:flex-row-reverse")}>
        {colours.length > 1 && (
          <div role="group" aria-label={tell(locale, "الألوان", "Colours", "ڕەنگەکان")} className={cn("pointer-events-auto flex gap-1.5 lg:gap-3", rtl && "flex-row-reverse")}>
            {colours.map((c, i) => (
              <button
                key={`${c.hex}-${i}`}
                type="button"
                aria-label={c.label}
                aria-pressed={i === on}
                onClick={(e) => {
                  const box = section.current?.getBoundingClientRect();
                  const own = e.currentTarget.getBoundingClientRect();
                  pour(i, own.left + own.width / 2 - (box?.left ?? 0), own.top + own.height / 2 - (box?.top ?? 0));
                }}
                className={cn("p-1 drop-shadow-[0_5px_5px_rgb(20_0_50/.45)] transition-transform duration-300", i === on && "-translate-y-2.5 rotate-[-4deg]")}
              >
                <span className="sample block h-14 w-12 lg:h-20 lg:w-16" style={{ backgroundColor: c.hex }} />
              </button>
            ))}
          </div>
        )}
        {now.shop && (
          <StoreLink href={now.shop.href} className={cn("pointer-events-auto inline-flex h-14 items-center gap-2 rounded-full bg-[#f4eefc] px-8 text-lg font-bold text-[#2b0c4d] lg:h-[4.25rem] lg:px-11 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}>
            {now.shop.label}
            <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
          </StoreLink>
        )}
      </div>
    </section>
  );
}
