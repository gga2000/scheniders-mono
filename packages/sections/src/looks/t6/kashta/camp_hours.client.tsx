"use client";

// Four photos of the same camp lie on each other, and the scroll dissolves
// one into the next. Nothing here waits for a tap: how far the shopper has
// scrolled IS the hour, so scrolling back turns the night back.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { emWidth } from "../../t3/mist/letters";
import { ScenePhoto } from "../../t3/shared";
import { CREAM, DUSK, PHOTOS } from "./desert";
import { HOURS, LAST, clockAt, photoAt, sandAt, stays, thereAt, type Hour } from "./hours";

/** The camp's photos are 1080 × 1924 on a phone and 2000 × 1123 on a
 *  computer. Their box is that shape and covers the window by itself, so the
 *  moving fire can be laid on the photographed one by its place in them, and
 *  the turning stars stop where the dunes and the tent begin. */
const CSS = `
.camp-hours{height:334svh;color:${CREAM};transition:color 500ms}
.camp-hours[data-hour=morning]{color:${DUSK}}
.camp-small{text-shadow:0 0 .8em rgb(64 24 44/.85),0 0 .2em rgb(64 24 44/.65);transition:text-shadow 500ms}
.camp-hours[data-hour=morning] .camp-small{text-shadow:none}
.camp-stage{position:sticky;top:0;height:100svh;min-height:34rem;overflow:hidden;container-type:size;--band:10.6rem}
.camp-view{position:absolute;inset:0 0 var(--band);overflow:hidden;container-type:size}
.camp-scene{position:absolute;bottom:0;--w:max(100cqw,56.13cqh);width:var(--w);aspect-ratio:1080/1924;left:calc((100cqw - var(--w))*.55)}
.camp-foot{position:absolute;inset-inline:0;bottom:calc(var(--band) - 1px);height:3rem;background:linear-gradient(to top,var(--sand),transparent)}
.camp-fire{position:absolute;left:45.97%;top:75.47%;width:51.94%;height:22.97%;-webkit-mask-image:radial-gradient(50% 50%,#000 58%,transparent);mask-image:radial-gradient(50% 50%,#000 58%,transparent)}
.camp-sky{overflow:hidden;-webkit-mask-image:linear-gradient(#000 48%,transparent 66%);mask-image:linear-gradient(#000 48%,transparent 66%)}
.camp-hint{animation:camp-nudge 2.6s 1.6s ease-in-out infinite}
@keyframes camp-nudge{0%,60%,100%{transform:none}75%{transform:translateY(7px)}}
@media (min-width:1024px){
.camp-hours{height:360svh}
.camp-stage{--band:0px;min-height:32rem}
.camp-scene{--w:max(100cqw,178.1cqh);aspect-ratio:2000/1123;left:calc((100cqw - var(--w))*.6)}
.camp-foot{display:none}
.camp-fire{left:43.98%;top:60%;width:35.94%;height:38.33%}
.camp-sky{-webkit-mask-image:linear-gradient(#000 40%,transparent 51%),conic-gradient(from 134deg at 26% 37.7%,transparent 0 92deg,#000 98deg 354deg,transparent);mask-image:linear-gradient(#000 40%,transparent 51%),conic-gradient(from 134deg at 26% 37.7%,transparent 0 92deg,#000 98deg 354deg,transparent);-webkit-mask-composite:source-in;mask-composite:intersect}
}
@media (prefers-reduced-motion:reduce){.camp-hint{animation:none}.camp-hours{transition:none}}
`;

const PICTURES: Record<Hour, [tall: string, wide: string]> = {
  sunset: [`${PHOTOS}/sunset.webp`, `${PHOTOS}/sunset-wide.webp`],
  night: [`${PHOTOS}/night.webp`, `${PHOTOS}/night-wide.webp`],
  stars: [`${PHOTOS}/stars.webp`, `${PHOTOS}/stars-wide.webp`],
  morning: [`${PHOTOS}/morning.webp`, `${PHOTOS}/morning-wide.webp`],
};

/** As large as the window's sky allows, and smaller when the words are many. */
const fit = (words: string) => 100 / Math.max(emWidth(words) * 0.88, 2.6);

export function CampHoursClient({ words, hint, products, locale }: { words: string[]; hint: string; products: (ReactNode | null)[]; locale: LocaleCode }) {
  const section = useRef<HTMLElement>(null);
  const fire = useRef<HTMLVideoElement>(null);
  const [hour, setHour] = useState(0);
  /** The hours after the first load once the page is up. */
  const [awake, setAwake] = useState(false);
  const [clip, setClip] = useState<"fire" | "fire-wide" | null>(null);
  const [burning, setBurning] = useState(false);
  const rtl = readsRtl(locale);

  useEffect(() => {
    const wake = () => {
      setAwake(true);
      if (window.matchMedia("(prefers-reduced-motion:reduce)").matches) return;
      setClip(window.matchMedia("(min-width:1024px)").matches ? "fire-wide" : "fire");
    };
    const later = window.setTimeout(wake, 1200);
    window.addEventListener("scroll", wake, { once: true, passive: true });
    return () => {
      window.clearTimeout(later);
      window.removeEventListener("scroll", wake);
    };
  }, []);

  useEffect(() => {
    const el = section.current;
    const stage = el?.querySelector<HTMLElement>("[data-camp-stage]");
    const clock = el?.querySelector<HTMLElement>("[data-camp-clock]");
    if (!el || !stage || !clock) return;
    const photos = [...el.querySelectorAll<HTMLElement>("[data-camp-photo]")];
    const things = [...el.querySelectorAll<HTMLElement>("[data-camp-of]")].map((node) => ({ node, from: Number(node.dataset.campOf), to: Number(node.dataset.campTo ?? node.dataset.campOf) }));
    const sky = el.querySelector<HTMLElement>("[data-camp-sky]");
    const still = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    const page = el.closest<HTMLElement>("[data-store-root]");
    let last = -1;
    let frame = 0;
    const show = (node: HTMLElement, much: number) => {
      node.style.opacity = String(much);
      node.style.visibility = much > 0.01 ? "visible" : "hidden";
    };
    const paint = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      // The shop's bar is in this sky, and leaves with it.
      page?.style.setProperty("--camp-gone", `${Math.min(Math.max(box.bottom - stage.clientHeight, -160), 0)}px`);
      const at = Math.min(Math.max(-box.top / Math.max(box.height - stage.clientHeight, 1), 0), 1) * LAST;
      if (at === last) return;
      last = at;
      photos.forEach((node, i) => show(node, photoAt(i, at)));
      for (const { node, from, to } of things) {
        show(node, thereAt(from, to, at));
        if (!still) node.style.transform = `translate3d(0,${((Math.min(Math.max(at, from), to) - at) * 40).toFixed(1)}px,0)`;
      }
      if (sky && !still) sky.style.transform = `scale(1.32) rotate(${((at - 2) * -11).toFixed(2)}deg)`;
      clock.textContent = clockAt(at);
      el.style.setProperty("--sand", sandAt(at));
      setHour(Math.round(at));
    };
    const ask = () => {
      frame ||= requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      page?.style.removeProperty("--camp-gone");
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, [awake]);

  // The fire burns only while it is on the screen.
  useEffect(() => {
    const video = fire.current;
    if (!video) return;
    if (hour === 1) void video.play().catch(() => setBurning(false));
    else video.pause();
  }, [hour, clip]);

  return (
    <section ref={section} data-camp-hours="" data-hour={HOURS[hour]} className="camp-hours relative" style={{ ["--sand" as string]: sandAt(0), backgroundColor: "var(--sand)" }}>
      <style href="bk-camp-hours" precedence="bk-sections">{CSS}</style>
      <div data-camp-stage="" className="camp-stage">
        <div className="camp-view" aria-hidden="true">
          {HOURS.map((name, i) =>
            i === 0 || awake ? (
              <div key={name} data-camp-photo="" className="absolute inset-0" style={i === 0 ? undefined : { opacity: 0, visibility: "hidden" }}>
                <div className="camp-scene">
                  <ScenePhoto src={PICTURES[name][0]} wide={PICTURES[name][1]} priority={i === 0} />
                  {name === "night" && clip && (
                    <video ref={fire} key={clip} muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1} onPlaying={() => setBurning(true)} className={cn("camp-fire object-fill transition-opacity duration-500", !burning && "opacity-0")}>
                      <source src={`${PHOTOS}/${clip}.webm`} type="video/webm" />
                      <source src={`${PHOTOS}/${clip}.mp4`} type="video/mp4" />
                    </video>
                  )}
                </div>
                {/* The stars turn over the still ground. */}
                {name === "stars" && (
                  <div className="camp-scene camp-sky">
                    <div data-camp-sky="" className="absolute inset-0 origin-[50%_62%]">
                      <ScenePhoto src={PICTURES.stars[0]} wide={`${PHOTOS}/stars-sky-wide.webp`} />
                    </div>
                  </div>
                )}
                {name === "sunset" && <div className="absolute inset-x-0 top-0 h-3/5 bg-gradient-to-b from-[#43204d]/60 to-transparent" />}
              </div>
            ) : null,
          )}
        </div>
        <div className="camp-foot" aria-hidden="true" />

        <div className={cn("absolute inset-x-5 top-[5.4rem] lg:left-[46cqw] lg:right-[4.5cqw] lg:top-[clamp(5.2rem,13cqh,9rem)]", rtl ? "text-right" : "text-left")}>
          <div className="relative h-[4rem] lg:h-[min(7rem,12cqh)]">
            {words.map((w, i) => {
              const Line = i === 0 ? "h1" : "p";
              return (
                <Line
                  key={HOURS[i]}
                  data-camp-of={i}
                  className={cn("absolute inset-x-0 bottom-0 whitespace-nowrap font-bk-display text-[min(3.4rem,calc(var(--fit)*.88cqw))] font-black leading-[1.2] lg:text-[min(5.6rem,9.5cqh,calc(var(--fit)*.47cqw))]", rtl && "[direction:rtl]")}
                  style={{ ["--fit" as string]: fit(w).toFixed(2), ...(i === 0 ? {} : { opacity: 0, visibility: "hidden" }) }}
                >
                  {w}
                </Line>
              );
            })}
          </div>
          {/* On a computer the hint stands beside the clock, so the product
              under it has room in a low window too. */}
          <div className={cn("lg:flex lg:items-end lg:gap-[2.4cqw]", rtl && "lg:flex-row-reverse")}>
            <p data-camp-clock="" aria-hidden="true" suppressHydrationWarning className="font-bk-display text-[36cqw] font-black leading-[.95] tabular-nums lg:text-[min(18rem,calc(34cqh-3rem),20cqw)]">
              {clockAt(0)}
            </p>
            {hint && (
              <p data-camp-of={0} className={cn("camp-small mt-1 flex items-center gap-2 text-base font-semibold lg:mb-[1.6cqh] lg:text-xl", rtl && "flex-row-reverse")}>
                <span className={cn(rtl && "[direction:rtl]")}>{hint}</span>
                <MaterialIcon name="arrow_downward" className="camp-hint text-[1.3em]" />
              </p>
            )}
          </div>
        </div>

        {stays(products).map(({ thing, from, to }) => (
          <div
            key={HOURS[from]}
            data-camp-of={from}
            data-camp-to={to}
            inert={hour < from || hour > to}
            className="absolute inset-x-5 bottom-[2.9rem] lg:bottom-[3.4rem] lg:left-auto lg:right-[4.5cqw] lg:w-[min(15.5cqw,25cqh,18rem)]"
            style={from === 0 ? undefined : { opacity: 0, visibility: "hidden" }}
          >
            {thing}
          </div>
        ))}
      </div>
    </section>
  );
}
