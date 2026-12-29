"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { T2Icon } from "../icons";
import { BUTTON_ON_INK, fillsBox, flow, longLine, QUIET_ON_INK, t2String } from "../kit";
import { isCutOut, Pic } from "../pic";
import { useSnap } from "../use-snap";
import { Readout } from "./readout";
import { useTorch } from "./use-torch";

export interface StageSlide {
  id: string;
  title: string;
  /** The title is the shop's own line, not the product's name. */
  written: boolean;
  name: string;
  image: string;
  /** A full photo with its own background, not a product shot on white. */
  scene: boolean;
  /** The same photo in the dark with the phone's flash on, and the phone with its inside in view; only our own opening photo has them. */
  night: string;
  inside: string;
  href: string;
  amount: string;
  currency: string;
  specs: { label: string; value: string }[];
}

/** Our opening photo stands taller than a phone's tile is wide. */
const SCENE_SIZES = "(max-width:1024px) 120vw, 55vw";
const PHOTO_SIZES = "(max-width:1024px) 100vw, 55vw";

/** What the light shows through the phone's back. It is only fetched once the light has been on. */
function Inside({ src }: { src: string }) {
  const [ready, setReady] = useState(false);
  return (
    <div aria-hidden="true" data-ready={ready || undefined} className="vt-inside">
      <div className="vt-scene">
        <Image src={src} alt="" fill loading="eager" sizes={SCENE_SIZES} onLoad={() => setReady(true)} className="object-cover" />
      </div>
    </div>
  );
}

function Slide({ slide: s, first, torch, cta, locale }: { slide: StageSlide; first: boolean; torch: boolean; cta: string; locale: LocaleCode }) {
  const card = useRef<HTMLElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLButtonElement>(null);
  const aim = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLHeadingElement>(null);
  const light = useTorch({ slide: card, room, flash, aim, line });
  // On a phone the line stands on our own opening photo, which leaves it the
  // room, and over a cut-out in the same tile. A shop's own photo may be dark
  // or busy anywhere: there the line has a tile above it.
  const ours = isCutOut(s.image);
  const onPhoto = ours && s.scene;
  const overDevice = ours && !s.scene;
  // A phone's window may leave a shop's photo more height than an upright or a
  // square one can cover: the line's tile takes the rest.
  const own = !ours;
  const enter = first && "volt-photo";
  return (
    <article ref={card} data-lit={light.lit || undefined} className={cn("vt-slide grid min-h-[max(460px,min(calc(100svh_-_var(--t2-over,0px)_-_var(--round)),780px))] w-full shrink-0 snap-center gap-1.5 lg:min-h-[max(470px,min(calc(100svh_-_var(--t2-over,0px)_-_var(--round)),820px))] lg:grid-cols-[5fr_6fr] lg:grid-rows-[1fr_auto] lg:gap-2", onPhoto ? "grid-rows-[1fr_auto] md:max-lg:grid-rows-[auto_1fr_auto]" : "grid-rows-[auto_1fr_auto]", own && "max-lg:flex max-lg:flex-col")}>
      <div
        ref={room}
        {...(torch ? light.hold : {})}
        className={cn(
          "vt-room relative col-start-1 select-none overflow-hidden rounded-[28px] bg-bk-surface-alt lg:col-start-2 lg:row-span-2 lg:row-start-1",
          onPhoto ? "row-start-1 md:max-lg:row-start-2" : "row-start-2",
          overDevice && "max-md:-mt-2 max-md:rounded-t-none",
          own && "max-lg:max-h-[calc((100vw_-_16px)/.735)] max-lg:flex-[1000_1_0%]",
        )}
      >
        {onPhoto ? (
          <div className={cn("vt-scene vt-day", enter)}>
            <Pic src={s.image} alt={s.name} mode="fill" priority={first} sizes={SCENE_SIZES} />
          </div>
        ) : s.scene ? (
          <Pic src={s.image} alt={s.name} mode="fill" priority={first} sizes={PHOTO_SIZES} className={cn("object-center", enter)} />
        ) : ours ? (
          <div className={cn("absolute inset-0", enter)}>
            <Pic src={s.image} alt={s.name} priority={first} sizes={PHOTO_SIZES} className="px-5 pb-6 pt-1 lg:p-14" />
          </div>
        ) : (
          <div className={cn("absolute inset-0", enter)}>
            <WholePhoto src={s.image} alt={s.name} priority={first} sizes={PHOTO_SIZES} crop={0.22} />
          </div>
        )}
        {torch && (
          <>
            {s.inside && light.used && <Inside src={s.inside} />}
            <div aria-hidden="true" className="vt-night">
              {s.night && (
                <div className="vt-scene">
                  <Image src={s.night} alt="" fill loading="lazy" fetchPriority="low" sizes={SCENE_SIZES} className="object-cover" />
                </div>
              )}
            </div>
            {s.night && (
              <div className="vt-scene pointer-events-none">
                <span aria-hidden="true" className="vt-pop" />
                <span ref={aim} aria-hidden="true" className="vt-aim" />
                <button ref={flash} type="button" tabIndex={-1} aria-hidden="true" onClick={light.toggle} className="vt-flash pointer-events-auto" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-center justify-end gap-3 lg:inset-x-5 lg:bottom-5">
              {light.lit && !light.moved && <p className="vt-hint min-w-0 flex-1 text-balance ps-2 font-bk-body text-[14px] font-medium leading-[1.5]">{t2String("torch_move", locale)}</p>}
              <button
                type="button"
                onClick={light.toggle}
                className="vt-switch pointer-events-auto inline-flex min-h-[52px] shrink-0 items-center gap-2.5 rounded-[18px] px-5 font-bk-body text-[15px] font-bold lg:min-h-14 lg:text-[17px]"
              >
                <T2Icon name="torch" className="h-5 w-5" />
                {t2String(light.lit ? "torch_off" : "torch_on", locale)}
              </button>
            </div>
          </>
        )}
      </div>
      <div
        className={cn(
          "vt-words pointer-events-none row-start-1 px-5 pt-6 max-lg:relative max-lg:col-start-1 lg:col-start-1",
          onPhoto ? "vt-on-photo max-md:[@media(max-height:700px)]:pt-4 md:max-lg:rounded-[28px] md:max-lg:bg-bk-surface-alt md:max-lg:pb-5" : "rounded-[28px] bg-bk-surface-alt pb-5",
          overDevice && "max-md:rounded-b-none max-md:pb-0",
          own && "max-lg:order-first max-lg:flex max-lg:flex-1 max-lg:shrink-0 max-lg:basis-auto max-lg:flex-col max-lg:justify-center",
          "lg:flex lg:flex-col lg:rounded-[28px] lg:bg-bk-surface-alt lg:px-10 lg:py-[clamp(24px,4.4svh,40px)]",
        )}
      >
        {/* On a computer its line takes the room above the name of the phone, and no more. */}
        <div className="vt-say">
          <h2
            ref={line}
            data-i18n-field={s.written ? "headline_i18n" : undefined}
            className={cn("vt-line text-balance font-bk-display text-[length:max(28px,var(--k)*clamp(44px,14.5vw,68px))] font-bold leading-[max(1.12,var(--t2-lead,0))]", locale === "ku" && "leading-[1.24]", first && "volt-in")}
            // Kurdish letters carry marks over and under them: its lines stand further apart, and smaller, over the phone.
            style={{ ...longLine(s.title, locale === "ku" ? 9 : 12, 5.3), ...fillsBox(s.title, locale, 1.12, 1.12) }}
          >
            {s.title}
          </h2>
        </div>
        {s.title !== s.name && <p className="mt-2 hidden font-bk-body text-xl font-medium lg:block">{s.name}</p>}
      </div>
      <div className={cn("col-start-1 overflow-hidden rounded-[28px] bg-bk-ink text-bk-surface lg:row-start-2", onPhoto ? "row-start-2 md:max-lg:row-start-3" : "row-start-3")}>
        {s.specs.length > 0 && <Readout specs={s.specs} className="border-b border-bk-surface/15 max-lg:[@media(max-height:600px)]:hidden" />}
        <StoreLink href={s.href} className="flex items-center justify-between gap-3 p-2.5 ps-5 lg:p-4 lg:ps-7">
          <span className="min-w-0 font-bk-display text-[26px] font-bold leading-none tabular-nums lg:text-[40px]">
            {s.title !== s.name && <span className={cn("mb-1.5 line-clamp-1 font-bk-body text-[13px] font-medium leading-[1.5] lg:hidden", QUIET_ON_INK)}>{s.name}</span>}
            <bdi>{s.amount}</bdi> <span className={cn("font-bk-body text-[13px] font-medium", QUIET_ON_INK)}>{s.currency}</span>
          </span>
          <span className={cn("inline-flex min-h-[52px] shrink-0 items-center gap-3 rounded-[20px] px-6 font-bk-body text-base font-bold", BUTTON_ON_INK)}>
            <span data-i18n-field="cta_label_i18n">{cta}</span>
            <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
          </span>
        </StoreLink>
      </div>
    </article>
  );
}

export function DeviceStageClient({ slides, cta, torch, locale }: { slides: StageSlide[]; cta: string; torch: boolean; locale: LocaleCode }) {
  const { ref, active, go } = useSnap(slides.length);
  // What the screen holds besides a slide: the bar, and the dots that say there are more.
  const round = slides.length > 1 ? "[--round:104px] lg:[--round:112px]" : "[--round:80px] lg:[--round:96px]";
  return (
    <section className={cn("relative px-2 lg:px-4", round, flow(locale))}>
      <div ref={ref} className="volt-track mx-auto flex max-w-[92rem] snap-x snap-mandatory gap-1.5 overflow-x-auto lg:gap-2">
        {slides.map((s, i) => (
          <Slide key={s.id} slide={s} first={i === 0} torch={torch && i === 0} cta={cta} locale={locale} />
        ))}
      </div>
      {slides.length > 1 && (
        <div className="mx-auto mt-1 flex max-w-[92rem] items-center justify-center">
          {slides.map((s, i) => (
            <button key={s.id} type="button" onClick={() => go(i)} aria-label={t2String("slide", locale, { n: i + 1 })} aria-current={i === active} className="grid h-11 place-items-center px-1">
              <span className={cn("block h-1.5 rounded-full bg-bk-ink transition-all duration-300 motion-reduce:transition-none", i === active ? "w-9" : "w-4 opacity-25")} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
