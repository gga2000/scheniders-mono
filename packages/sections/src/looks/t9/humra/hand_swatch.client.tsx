"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say } from "../../t3/shared";
import type { SwatchSet } from "./hand_swatch";
import { PHOTOS } from "./shades";
import { Smear } from "./smear";

/** The same arm three times, pixel on pixel. */
const SKINS = [
  { id: "fair", colour: "#e8bdae", ar: "بشرة فاتحة", en: "Fair skin" },
  { id: "olive", colour: "#d39465", ar: "بشرة حنطية", en: "Olive skin" },
  { id: "deep", colour: "#8d4b30", ar: "بشرة سمرة", en: "Deep skin" },
] as const;

const CSS = `
.swatch-swipe{animation:swatch-swipe 620ms cubic-bezier(.3,.1,.2,1) both paused}
[data-seen] .swatch-swipe{animation-play-state:running}
@keyframes swatch-swipe{from{clip-path:inset(0 -20% 100% -20%)}to{clip-path:inset(-5% -20% -5% -20%)}}
@media (prefers-reduced-motion:reduce){.swatch-swipe{animation:none}}
`;

export function HandSwatchClient({
  heading,
  note,
  sets,
  buttonLabel,
  locale,
}: {
  heading: string;
  note: string;
  sets: SwatchSet[];
  /** Empty on the product's own page: its buy button is already there. */
  buttonLabel: string;
  locale: LocaleCode;
}) {
  const [skin, setSkin] = useState<(typeof SKINS)[number]["id"]>("olive");
  const [which, setWhich] = useState(0);
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState(false);
  const arm = useRef<HTMLDivElement>(null);
  const rtl = readsRtl(locale);
  const set = sets[which] ?? sets[0];
  const shade = set.colours[at] ?? set.colours[0];

  useEffect(() => {
    const el = arm.current;
    if (!el) return;
    const watch = new IntersectionObserver((all) => {
      if (!all.some((s) => s.isIntersecting)) return;
      setSeen(true);
      watch.disconnect();
    }, { threshold: 0.35 });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  return (
    <section data-hand-swatch="" className="relative overflow-hidden bg-[#c70611] text-[#fff1ea]">
      <style href="bk-hand-swatch" precedence="bk-sections">{CSS}</style>
      <div className={cn("relative z-10 px-5 pt-14 lg:absolute lg:inset-x-0 lg:top-0 lg:px-16 lg:pt-20", rtl ? "text-right" : "text-left")}>
        <h2 data-i18n-field="heading_i18n" className="font-bk-display text-[2.7rem] font-bold leading-[1.3] text-balance lg:text-[5.5rem] lg:leading-[1.2]">{heading}</h2>
        <div role="group" aria-label={say(locale, "لون البشرة", "Skin tone")} className={cn("-mx-1 mt-3 flex items-center lg:mt-6", rtl && "flex-row-reverse")}>
          {SKINS.map((s) => (
            <button key={s.id} type="button" onClick={() => setSkin(s.id)} aria-pressed={s.id === skin} aria-label={say(locale, s.ar, s.en)} className={cn("flex h-12 w-12 items-center justify-center lg:h-16 lg:w-16", PRESSABLE)}>
              <span style={{ backgroundColor: s.colour }} className={cn("block rounded-full transition-[width,height,box-shadow] duration-300", s.id === skin ? "h-9 w-9 shadow-[0_0_0_3px_#fff1ea] lg:h-12 lg:w-12" : "h-7 w-7 lg:h-9 lg:w-9")} />
            </button>
          ))}
        </div>
      </div>

      <div ref={arm} data-seen={seen ? "" : undefined} className="relative -mt-[16vw] aspect-[4/5] w-full lg:mt-0 lg:aspect-[16/9.6]">
        <div className="absolute inset-0 [mask-image:linear-gradient(transparent,#000_18%_84%,transparent)]">
          {SKINS.map((s) => (
            <FillPhoto key={s.id} src={`${PHOTOS}/arm-${s.id}.webp`} sizes="(min-width:1024px) 100vw, 170vw" className={cn("transition-opacity duration-500 motion-reduce:transition-none", s.id !== skin && "opacity-0")} />
          ))}
        </div>
        <div key={set.id} className={cn("absolute inset-x-[7%] top-[35.5%] flex h-[33%] justify-center lg:inset-x-[22%] lg:top-[36%] lg:h-[34%] lg:justify-around", rtl && "flex-row-reverse")}>
          {set.colours.map((c, i) => (
            <button key={c.label} type="button" onClick={() => setAt(i)} aria-pressed={c === shade} aria-label={c.label} className="group relative flex h-full flex-1 justify-center">
              <span className={cn("block h-full transition-transform duration-300", c === shade ? "-translate-y-[5%]" : "")}>
                <Smear colour={c.hex} className="swatch-swipe h-full" />
              </span>
              <span className={cn("absolute -bottom-3 h-2 w-2 rounded-full bg-[#fff1ea] shadow-[0_1px_4px_rgb(60_0_10/.5)] transition-opacity duration-300 lg:-bottom-6 lg:h-3 lg:w-3", c !== shade && "opacity-0")} />
            </button>
          ))}
        </div>
      </div>

      <div className={cn("relative z-10 -mt-[24vw] px-5 pb-12 lg:absolute lg:inset-x-0 lg:bottom-0 lg:mt-0 lg:flex lg:items-end lg:justify-between lg:gap-10 lg:px-16 lg:pb-14", rtl ? "text-right lg:flex-row-reverse" : "text-left")}>
        <div>
          <p aria-live="polite" className="font-bk-display text-[2rem] font-bold leading-[1.35] lg:text-[3.4rem]">{shade.label}</p>
          <p className="text-lg font-semibold leading-snug lg:text-2xl">{set.name}</p>
          <LookPrice product={{ price: set.price, compare_at_price: set.compare }} locale={locale} className="mt-1 text-xl font-bold lg:text-2xl" />
        </div>
        <div className={cn("flex flex-col gap-4 lg:gap-6", rtl ? "items-end lg:items-start" : "items-start lg:items-end")}>
          {sets.length > 1 && (
            <div className={cn("mt-6 flex flex-wrap gap-2 lg:mt-0", rtl && "flex-row-reverse")}>
              {sets.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={i === which}
                  onClick={() => {
                    setWhich(i);
                    setAt(0);
                  }}
                  className={cn("min-h-11 rounded-full px-4 text-base font-semibold transition-colors duration-300 lg:min-h-14 lg:px-6 lg:text-lg", i === which ? "bg-[#fff1ea] text-[#3a0610]" : "bg-[#3a0610]/25", PRESSABLE)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          {buttonLabel && (
            <StoreLink href={set.href} className={cn("inline-flex min-h-14 items-center gap-2.5 rounded-full bg-[#3a0610] px-7 text-lg font-bold text-[#fff1ea] lg:min-h-16 lg:px-10 lg:text-xl", rtl && "flex-row-reverse", PRESSABLE)}>
              {buttonLabel}
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
            </StoreLink>
          )}
          {note && <p data-i18n-field="body_i18n" className="text-sm font-medium lg:text-base">{note}</p>}
        </div>
      </div>
    </section>
  );
}
