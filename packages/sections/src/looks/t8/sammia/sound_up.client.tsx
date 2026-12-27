"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, ScenePhoto } from "../../t3/shared";
import { say } from "../say";
import { CAIRO, titleLeading, titleType, titleWidth } from "../title";
import { angleOf, bandAt, LOUDEST, makeBooth } from "./booth";
import { makeDrum } from "./drum";
import type { Band } from "./loudness";
import { NowPlaying } from "./now_playing";
import { makePowder } from "./powder";

/** Where the speaker and the knob are in the photo, in parts of its width. A
 *  phone gets a tall photo as high as the stage; a computer a wide one with
 *  the speaker in the half the words leave free, turned round for a page
 *  that reads from the left. On a narrow one (an iPad on its side) the stage
 *  is only as high as leaves 18rem beside the knob for the product. The words
 *  have the room from the page's edge to the speaker's ring. */
const CSS = `
.loud{--high:max(33rem,min(100svh - var(--above,2.25rem),205vw));--w:max(100vw,calc(var(--high)/1.2289));--cone-x:50%;--cone-y:calc(var(--high) - var(--w)*.68505);--knob-x:calc(50% - var(--w)*.0006);--knob-y:calc(var(--high) - var(--w)*.30366);--r:calc(var(--w)*.098);--cone:calc(var(--w)*.4234);--photo-h:calc(var(--w)*1.2289);--photo-x:calc(50% - var(--w)/2);height:var(--high)}
.loud-photo{left:var(--photo-x);bottom:0;width:var(--w);height:var(--photo-h)}
.loud-cone{left:calc(var(--cone-x) - var(--cone)/2);top:calc(var(--cone-y) - var(--cone)/2);width:var(--cone);height:var(--cone);will-change:transform}
.loud-powder{left:calc(var(--cone-x) - var(--cone));top:calc(var(--cone-y) - var(--cone));width:calc(var(--cone)*2);height:calc(var(--cone)*2)}
.loud-knob{left:calc(var(--knob-x) - var(--r)*1.42);top:calc(var(--knob-y) - var(--r)*1.42);width:calc(var(--r)*2.84);height:calc(var(--r)*2.84)}
.loud-word{transition:font-weight 240ms ease-out,scale 240ms ease-out;transform-origin:50% 100%}
.loud-dim{background:radial-gradient(circle at var(--cone-x) var(--cone-y),rgb(40 0 0/.35),rgb(24 0 0/.82) 75%);transition:opacity 300ms}
.loud-hot{background:radial-gradient(circle at var(--cone-x) var(--cone-y),#fff,rgb(255 255 255/0) 68%);mix-blend-mode:soft-light;transition:opacity 300ms}
.loud-dot{left:50%;top:50%;width:calc(var(--r)*.095);height:calc(var(--r)*.095);margin:calc(var(--r)*-.0475);transition:background-color 200ms,box-shadow 200ms}
.loud[data-level="10"] .loud-shake{animation:loud-shake 90ms linear infinite alternate}
@media (max-width:1023px) and (max-height:600px){.loud-hear,.loud-band{margin-top:-1.1rem}}
@keyframes loud-shake{from{translate:-1.5px 1px}to{translate:1.5px -1px}}
@media (min-width:1024px){
.loud{--high:max(34rem,min(100svh - var(--above,2.25rem),60rem,(75vw - 21rem)*1.21));--w:max(106vw,calc(var(--high)*2.459));--cone-x:25%;--cone-y:calc(var(--high) - var(--w)*.20293);--knob-x:calc(25% + var(--w)*.24382);--knob-y:calc(var(--high) - var(--w)*.0854);--r:calc(var(--w)*.0616);--cone:calc(var(--w)*.2681);--photo-h:calc(var(--w)*.40667);--photo-x:calc(25% - var(--w)*.32139);--side:max(3rem,calc(50% - 43rem));--free:calc(75vw - var(--w)*.24382 - var(--r)*1.5 - max(3rem,50vw - 43rem) - .5rem);--room:min(calc(75vw - var(--w)*.163 - max(3rem,50vw - 43rem) - 2rem),47rem)}
.loud[data-turned]{--cone-x:75%;--knob-x:calc(75% - var(--w)*.24382);--photo-x:calc(75% - var(--w)*.67861)}
.loud[data-turned] :is(.loud-photo,.loud-cone){scale:-1 1}
}
@media (prefers-reduced-motion:reduce){.loud-word,.loud-dim,.loud-hot,.loud-dot{transition:none}.loud[data-level] .loud-shake{animation:none}}
`;

const ON_PHONE = { wide: "93vw", high: "(var(--cone-y) - var(--w)*.262 - 4rem)", leading: 1.1 };
const ON_COMPUTER = { wide: "var(--room)", high: "(var(--knob-y) - var(--r)*1.42 - 6.5rem)", leading: 1.14 };
const BESIDE_KNOB = { wide: "min(25rem,var(--free))", high: "3.2rem", leading: 1.22 };

/** Where the knob stands when the page is new: loud enough to see it move. */
const FIRST_LEVEL = 5;

export function SoundUpClient({ heading, bands, sound, button, locale }: { heading: string; bands: Band[]; sound: boolean; button: { label: string; href: string } | null; locale: LocaleCode }) {
  const [level, setLevel] = useState(0);
  const [playing, setPlaying] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const cone = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const powder = useRef<HTMLCanvasElement>(null);
  const [drum] = useState(makeDrum);
  const [seen, setSeen] = useState(true);
  const [grains] = useState(makePowder);
  const [booth] = useState(() =>
    makeBooth(
      (at, beat, still) => {
        const loud = at / LOUDEST;
        if (mark.current) mark.current.style.transform = `rotate(${angleOf(at).toFixed(2)}deg)`;
        if (cone.current) cone.current.style.transform = `scale(${(1 + beat * loud * 0.075).toFixed(4)})`;
        if (word.current) word.current.style.transform = `scale(${(1 + beat * loud * loud * 0.045).toFixed(4)})`;
        if (powder.current && !still) grains.draw(powder.current, beat, loud);
      },
      setLevel,
      setSeen,
    ),
  );
  const rtl = readsRtl(locale);
  const band = bands[bandAt(level, bands.length)];

  useEffect(() => (stage.current ? booth.start(stage.current, FIRST_LEVEL) : undefined), [booth]);
  useEffect(() => drum.level(level), [drum, level]);
  // Out of sight, or in another tab, it is quiet.
  useEffect(() => {
    if (!playing || !seen) return;
    const listen = () => (document.hidden ? drum.stop() : drum.play(level));
    document.addEventListener("visibilitychange", listen);
    return () => {
      document.removeEventListener("visibilitychange", listen);
      drum.stop();
    };
    // The level has its own effect; this one only starts and stops.
  }, [drum, playing, seen, level]);

  return (
    <section data-sound-up="" className="bg-[#7d0402] text-[#fff4ef]">
      <style href="bk-sound-up" precedence="bk-sections">{CSS}</style>
      <div ref={stage} data-level={level} data-turned={rtl ? undefined : ""} className="loud relative select-none overflow-hidden">
        <div className="loud-shake absolute inset-0">
          <div aria-hidden="true" className="loud-photo absolute">
            <ScenePhoto src="/example-products/looks/t8_sammia/speaker.webp" wide="/example-products/looks/t8_sammia/speaker-wide.webp" priority />
          </div>
          <div ref={cone} aria-hidden="true" className="loud-cone absolute">
            <FillPhoto src="/example-products/looks/t8_sammia/cone.webp" sizes="(min-width:1024px) 640px, 74vw" priority className="lg:hidden" />
            <FillPhoto src="/example-products/looks/t8_sammia/cone-wide.webp" sizes="(min-width:1024px) 640px, 74vw" priority className="hidden lg:block" />
          </div>
          <span aria-hidden="true" className="loud-dim absolute inset-0" style={{ opacity: Math.max(0, 1 - level / 4.5) }} />
          <span aria-hidden="true" className="loud-hot absolute inset-0" style={{ opacity: Math.max(0, level - 4) / 6 }} />
          <canvas ref={powder} aria-hidden="true" className="loud-powder pointer-events-none absolute" />
        </div>

        <h1
          className={cn("pointer-events-none absolute inset-x-0 top-16 flex h-[calc(var(--cone-y)-var(--w)*.262-4rem)] items-center justify-center text-center font-bk-display text-[length:var(--phone)] leading-[var(--leading)] lg:top-24 lg:h-[calc(var(--knob-y)-var(--r)*1.42-6.5rem)] lg:w-[48%] lg:text-[length:var(--wide)] [&>span]:w-[var(--phone-block)] [&>span]:shrink-0 lg:[&>span]:w-[var(--wide-block)]", rtl ? "lg:left-auto lg:right-[var(--side)] lg:justify-start lg:text-right lg:[direction:rtl]" : "lg:left-[var(--side)] lg:right-auto lg:justify-start lg:text-left")}
          style={
            {
              "--leading": titleLeading(heading, 1.12),
              "--phone": titleType(heading, ON_PHONE, CAIRO),
              "--phone-block": titleWidth(heading, ON_PHONE, CAIRO),
              "--wide": titleType(heading, ON_COMPUTER, CAIRO),
              "--wide-block": titleWidth(heading, ON_COMPUTER, CAIRO),
            } as CSSProperties
          }
        >
          <span ref={word} className="loud-word block text-balance" style={{ fontWeight: Math.min(900, 340 + level * 70), scale: `${(0.9 + level * 0.01).toFixed(3)}` }}>{heading}</span>
        </h1>

        <Dial level={level} />
        <div
          role="slider"
          tabIndex={0}
          aria-label={heading}
          aria-valuemin={0}
          aria-valuemax={LOUDEST}
          aria-valuenow={level}
          aria-valuetext={band?.word}
          onPointerDown={booth.onPointerDown}
          onPointerMove={booth.onPointerMove}
          onPointerUp={booth.onPointerUp}
          onPointerCancel={booth.onPointerCancel}
          onKeyDown={booth.onKeyDown}
          className="loud-knob absolute cursor-grab touch-pan-y rounded-full outline-offset-4 active:cursor-grabbing"
        >
          <span ref={mark} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${angleOf(0)}deg)` }}>
            <span className="absolute left-1/2 top-[18.5%] h-[13%] w-[3.6%] -translate-x-1/2 rounded-full bg-[#fff4ef] shadow-[0_0_14px_#ffb29c]" />
          </span>
        </div>

        <p className={cn("loud-band pointer-events-none absolute top-[var(--knob-y)] flex w-[calc(50%-var(--r)*1.42-1rem)] -translate-y-1/2 flex-col font-bold leading-tight lg:top-auto lg:w-[min(25rem,var(--free))] lg:translate-y-0 lg:bottom-[calc(3.5rem+7.4rem)]", rtl ? "right-4 items-end text-right lg:right-[var(--side)]" : "left-4 items-start text-left lg:left-[var(--side)]")}>
          <span className="font-bk-display text-[2.9rem] font-black leading-none tabular-nums lg:hidden">{level}</span>
          <span
            key={band?.word}
            aria-live="polite"
            className="mt-1 text-[1.15rem] text-balance lg:font-bk-display lg:text-[length:var(--band)] lg:font-black lg:leading-[1.2]"
            style={{ "--band": titleType(band?.word ?? "", BESIDE_KNOB, CAIRO) } as CSSProperties}
          >
            {band?.word}
          </span>
        </p>

        {sound && (
          <button
            type="button"
            aria-pressed={playing}
            onClick={() => {
              // The first sound must start inside the press itself.
              if (playing) drum.stop();
              else drum.play(level);
              setPlaying(!playing);
            }}
            className={cn("loud-hear absolute top-[var(--knob-y)] flex w-[calc(50%-var(--r)*1.42-1rem)] -translate-y-1/2 flex-col gap-1.5 text-[.95rem] font-bold lg:top-auto lg:bottom-10 lg:w-24 lg:translate-y-0 lg:items-center lg:text-lg", rtl ? "left-4 items-start lg:left-10" : "right-4 items-end lg:right-10", PRESSABLE)}
          >
            <span className={cn("flex h-14 w-14 items-center justify-center rounded-full", playing ? "bg-[#fff4ef] text-[#a00502]" : "bg-black/25 ring-2 ring-inset ring-white/70")}>
              <MaterialIcon name={playing ? "volume_up" : "volume_off"} className="text-[1.7rem]" />
            </span>
            <span className="min-w-14 whitespace-nowrap text-center lg:min-w-0">{playing ? say(locale, "سكّته", "Mute", "بێدەنگی بکە") : say(locale, "اسمعه", "Listen", "گوێ بگرە")}</span>
          </button>
        )}

        <NowPlaying key={band?.product?.id ?? "all"} product={band?.product ?? null} button={button} locale={locale} className={cn("absolute inset-x-3 bottom-3 lg:inset-x-auto lg:bottom-14 lg:w-[min(25rem,var(--free))]", rtl ? "lg:right-[var(--side)]" : "lg:left-[var(--side)]")} />
      </div>
    </section>
  );
}

/** The numbers round the knob, lit up to where it stands. */
function Dial({ level }: { level: number }) {
  return (
    <span aria-hidden="true" className="loud-knob pointer-events-none absolute">
      {Array.from({ length: LOUDEST + 1 }, (_, i) => (
        <span
          key={i}
          className={cn("loud-dot absolute rounded-full", i <= level && level > 0 ? "bg-[#fff4ef] shadow-[0_0_12px_2px_#ff9d86]" : "bg-[#4a0200]")}
          style={{ transform: `rotate(${angleOf(i)}deg) translateY(calc(var(--r)*-1.25))` }}
        />
      ))}
    </span>
  );
}
