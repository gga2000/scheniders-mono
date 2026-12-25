"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { ScenePhoto, say } from "../../t3/shared";
import { PHOTOS, plaster, SUNLIT, widthOf } from "./wall";
import { plantScene, UPRIGHT, type PlantScene, type Scene } from "./watering";

const TALL: Scene = {
  clip: "grow",
  rests: [0, 1.8, 3.25, 4.5],
  word: { x: 0.06, y: 0.27, w: 0.88, h: 0.2 },
  pot: { x: 0.5, half: 0.17, soil: 0.735 },
  ledge: 0.905,
  stands: [0.905, 0.828],
  pours: [
    [0.769, 0.431],
    [0.769, 0.42],
    [0.789, 0.251],
  ],
};
const WIDE: Scene = {
  clip: "grow-wide",
  rests: [0, 2.0, 3.15, 4.6],
  word: { x: 0.24, y: 0.37, w: 0.7, h: 0.28 },
  pot: { x: 0.167, half: 0.055, soil: 0.727 },
  ledge: 0.905,
  stands: [0.315, 0.8135],
  pours: [
    [0.268, 0.414],
    [0.268, 0.4],
    [0.276, 0.194],
  ],
};
/** The tall photo in a low phone window: slid up under the shop's bar, with
 *  the word small enough to stay clear of it. */
const LOW: Scene = { ...TALL, word: { x: 0.06, y: 0.32, w: 0.88, h: 0.145 } };
/** Waterings until it flowers. */
const LAST = TALL.pours.length;

const WIDE_SCREEN = "(min-width:1024px)";
const LOW_SCREEN = "(min-aspect-ratio:3/5) and (max-width:1023px)";
const watchScreen = (changed: () => void) => {
  const screens = [WIDE_SCREEN, LOW_SCREEN].map((s) => window.matchMedia(s));
  screens.forEach((s) => s.addEventListener("change", changed));
  return () => screens.forEach((s) => s.removeEventListener("change", changed));
};
const sceneNow = () => (window.matchMedia(WIDE_SCREEN).matches ? WIDE : window.matchMedia(LOW_SCREEN).matches ? LOW : TALL);

// The home page is the same wall from top to bottom, also between two
// sections and before the next one has come up. On a phone the photo slides
// up under the shop's bar, and the button up to the pot's foot, as far as the
// window needs to show them both.
const CSS = `
[data-store-root]:has([data-water-grow]){background:${SUNLIT} url(${PHOTOS}/plaster.webp) 0 0/380px!important;background-blend-mode:multiply!important}
.water-grow{--up:clamp(-41vw,calc(100svh - 177.78vw - 4.4rem),-28vw);--lift:clamp(2.5rem,calc(7rem + var(--up) + 177.78vw - 100svh),15.8vw)}
.water-stage{margin-top:var(--up)}
.water-pour{margin-top:calc(var(--lift)*-1)}
.water-pour>:first-child{height:4rem}
@media ${LOW_SCREEN}{.water-pour>:first-child{height:3.5rem}}
@media (min-width:1024px){.water-stage,.water-pour{margin-top:0}.water-pour>:first-child{height:4.5rem}}
.sandana-can{transform:rotate(${UPRIGHT}deg)}
.sandana-can[data-waits]{animation:sandana-nudge 4.6s 2.4s ease-in-out infinite}
@keyframes sandana-nudge{0%,80%,100%{transform:rotate(${UPRIGHT}deg)}86%{transform:rotate(${UPRIGHT - 11}deg)}92%{transform:rotate(${UPRIGHT + 2}deg)}}
@media (prefers-reduced-motion:reduce){.sandana-can[data-waits]{animation:none}}
`;

export function WaterGrowClient({
  words,
  line,
  pourLabel,
  shop,
  locale,
}: {
  /** On the wall before the first watering, between them, and in flower. */
  words: { start: string; again: string; done: string };
  line: string;
  pourLabel: string;
  shop: { label: string; href: string } | null;
  locale: LocaleCode;
}) {
  const scene = useSyncExternalStore(watchScreen, sceneNow, () => TALL);
  const [drunk, setDrunk] = useState(0);
  const [busy, setBusy] = useState(false);
  const [painted, setPainted] = useState(false);
  /** The clip never came: the photo of the grown plant stands in for it. */
  const [stills, setStills] = useState(false);
  const engine = useRef<PlantScene | null>(null);
  const had = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const wall = useRef<HTMLCanvasElement>(null);
  const rain = useRef<HTMLCanvasElement>(null);
  const clip = useRef<HTMLVideoElement>(null);
  const carrier = useRef<HTMLDivElement>(null);
  const can = useRef<HTMLDivElement>(null);
  const rose = useRef<HTMLSpanElement>(null);

  const word = drunk === 0 ? words.start : drunk < LAST ? words.again : words.done;
  const latest = useRef(word);

  useEffect(() => {
    const poster = stage.current?.querySelector<HTMLImageElement>("picture img");
    if (!stage.current || !wall.current || !rain.current || !clip.current || !carrier.current || !can.current || !rose.current || !poster) return;
    const made = plantScene(
      { stage: stage.current, wall: wall.current, rain: rain.current, clip: clip.current, carrier: carrier.current, can: can.current, rose: rose.current, poster },
      scene,
      had.current,
      setPainted,
    );
    engine.current = made;
    void made.say(latest.current, false);
    return () => made.free();
  }, [scene]);

  useEffect(() => {
    if (latest.current === word) return;
    latest.current = word;
    void engine.current?.say(word, true);
  }, [word]);

  const pour = async () => {
    if (busy || drunk >= LAST || !engine.current) return;
    const next = drunk + 1;
    setBusy(true);
    const grew = await engine.current.water(next, () => {
      had.current = next;
      setDrunk(next);
    });
    if (!grew) {
      had.current = LAST;
      setStills(true);
      setDrunk(LAST);
    }
    setBusy(false);
  };

  const rtl = readsRtl(locale);
  const place = { left: `${scene.word.x * 100}%`, top: `${scene.word.y * 100}%`, width: `${scene.word.w * 100}%`, height: `${scene.word.h * 100}%` } satisfies CSSProperties;
  const photo = stills ? "grow-4" : "grow-0";
  const flowers = drunk === LAST && !busy;
  return (
    <section data-water-grow="" className="water-grow relative overflow-hidden text-[#fff4ea] lg:h-[min(56.15vw,calc(100svh-2.25rem))]" style={plaster(SUNLIT)}>
      <style href="bk-water-grow" precedence="bk-sections">{CSS}</style>
      <div ref={stage} className="water-stage relative aspect-[1080/1920] w-full lg:absolute lg:inset-x-0 lg:bottom-0 lg:aspect-[2000/1123]">
        {/* The front of the ledge runs out into the wall's own plaster. */}
        <div className="absolute inset-0 [mask-image:linear-gradient(#000_92.5%,transparent)]">
          <ScenePhoto src={`${PHOTOS}/${photo}.webp`} wide={`${PHOTOS}/${photo}-wide.webp`} priority />
          <video key={scene.clip} ref={clip} muted playsInline preload="none" disablePictureInPicture aria-hidden="true" tabIndex={-1} className={cn("absolute inset-0 h-full w-full object-cover", (drunk === 0 || stills) && "opacity-0")}>
            <source src={`${PHOTOS}/${scene.clip}.webm`} type="video/webm" />
            <source src={`${PHOTOS}/${scene.clip}.mp4`} type="video/mp4" />
          </video>
          <canvas ref={wall} aria-hidden="true" className={cn("absolute inset-0 h-full w-full font-bk-display transition-opacity duration-300", !painted && "opacity-0")} />
        </div>
        {/* The words themselves; the canvas paints them on the plaster. */}
        <h1 style={place} className={cn("absolute flex items-center justify-center whitespace-nowrap font-bk-display font-bold leading-none [container-type:size]", painted && "opacity-0")}>
          <span style={{ fontSize: `min(${(100 / widthOf(word)).toFixed(1)}cqw,72cqh)` }}>{word}</span>
        </h1>
        <canvas ref={rain} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
        {/* The plant and the can answer to a tap as the button does. */}
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => void pour()} className="absolute inset-x-0 bottom-0 top-[45%] lg:right-1/2 lg:top-1/3" />
        <div ref={carrier} aria-hidden="true" className="pointer-events-none absolute left-[70.5%] top-[74.3%] w-[40%] lg:left-[24%] lg:top-[71.25%] lg:w-[15%]">
          <span className={cn("absolute left-[42%] top-[88%] h-[11%] w-[50%] rounded-[50%] bg-[#5a0628] opacity-60 blur-[3px] transition-opacity duration-200", (busy || drunk === LAST) && "opacity-0")} />
          <div ref={can} className="sandana-can relative" data-waits={drunk === 0 && !busy ? "" : undefined}>
            <Image src={`${PHOTOS}/can-tipped.webp`} alt="" width={1000} height={756} sizes="(min-width:1024px) 15vw, 40vw" loading="eager" className="block h-auto w-full" />
            <span ref={rose} className="absolute left-[5%] top-[81%]" />
          </div>
        </div>
      </div>

      <div className={cn("water-pour relative flex flex-col items-center gap-3 px-5 pb-9 text-center lg:absolute lg:bottom-[17%] lg:right-[6%] lg:gap-5 lg:p-0", rtl ? "lg:items-end lg:text-right" : "lg:items-end lg:text-left")}>
        {flowers && shop ? (
          <StoreLink href={shop.href} className={cn("inline-flex items-center gap-2.5 rounded-full bg-[#fff4ea] px-9 font-bk-display text-xl font-bold text-[#43081f] shadow-[0_10px_24px_rgb(90_4_40/.35)] lg:order-2 lg:px-12 lg:text-2xl", rtl && "flex-row-reverse", PRESSABLE)}>
            {shop.label}
            <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
          </StoreLink>
        ) : (
          <button
            type="button"
            onClick={() => void pour()}
            aria-disabled={busy || undefined}
            aria-label={say(locale, `${pourLabel}، ${drunk} من ${LAST}`, `${pourLabel}, ${drunk} of ${LAST}`)}
            className={cn("inline-flex items-center gap-2.5 rounded-full bg-[#fff4ea] px-9 font-bk-display text-xl font-bold text-[#43081f] shadow-[0_10px_24px_rgb(90_4_40/.35)] lg:order-2 lg:px-12 lg:text-2xl", rtl && "flex-row-reverse", PRESSABLE)}
          >
            <MaterialIcon name="water_drop" className="text-2xl text-[#d02a66]" />
            {pourLabel}
          </button>
        )}
        {line && <p className="text-lg font-semibold text-[#2e0414] lg:order-1 lg:text-2xl lg:font-medium lg:text-[#fff4ea]">{line}</p>}
      </div>
    </section>
  );
}
