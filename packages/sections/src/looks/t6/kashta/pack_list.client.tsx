"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPieces, formatPriceParts } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { ScenePhoto, say, type SlimProduct } from "../../t3/shared";
import { useAddProducts } from "../../t3/use-add";
import { CREAM, DUSK, EMBER, PHOTOS } from "./desert";

// One lantern photographed twice from the same spot, turned down and turned
// up: the bright photo comes over the dark one as the list fills. It is
// never quite out, so the list has a light to be read by.
const CSS = `
.pack-list{background:#010616;color:${CREAM}}
.pack-photo{-webkit-mask-image:linear-gradient(transparent,#000 22%);mask-image:linear-gradient(transparent,#000 22%)}
.pack-light{transition:opacity 900ms cubic-bezier(.2,.7,.2,1)}
.pack-thing{color:rgb(255 241 223/.72);transition:color 420ms,text-shadow 420ms}
.pack-thing[aria-pressed=true]{color:#ffd294;text-shadow:0 0 26px rgb(255 154 61/.55)}
.pack-name{font-size:clamp(1.15rem,calc(var(--fit)*.56cqw),2.15rem)}
.pack-tick{transition:background-color 260ms,border-color 260ms}
.pack-lit{animation:pack-breathe 3.4s ease-in-out infinite}
@keyframes pack-breathe{0%,100%{opacity:.35}38%{opacity:.75}52%{opacity:.5}70%{opacity:.85}}
@media (min-width:1024px){.pack-photo{-webkit-mask-image:none;mask-image:none}.pack-name{font-size:clamp(1.6rem,calc(var(--fit)*.27cqw),3.3rem)}}
@media (prefers-reduced-motion:reduce){.pack-light,.pack-thing,.pack-tick{transition:none}.pack-lit{animation:none;opacity:.5}}
`;

/** A name is as large as its line allows; a long one takes two lines. */
const fit = (name: string) => (100 / (Math.max(name.length > 20 ? Math.ceil(name.length / 2) + 4 : name.length, name.length > 20 ? 17 : 9) * 0.46)).toFixed(2);

export function PackListClient({ heading, hint, button, things, locale }: { heading: string; hint: string; button: string; things: SlimProduct[]; locale: LocaleCode }) {
  const [packed, setPacked] = useState<readonly string[]>([]);
  const [added, setAdded] = useState(false);
  const add = useAddProducts();
  const rtl = readsRtl(locale);
  const chosen = things.filter((p) => packed.includes(p.id));
  const total = formatPriceParts(chosen.reduce((sum, p) => sum + p.price, 0), locale);
  const light = 0.3 + (0.7 * chosen.length) / things.length;

  const tick = (id: string) => {
    setAdded(false);
    setPacked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  };

  return (
    <section data-pack-list={chosen.length} className="pack-list relative overflow-hidden">
      <style href="bk-pack-list" precedence="bk-sections">{CSS}</style>
      <div aria-hidden="true" className={cn("pack-photo absolute inset-x-0 bottom-0 h-[46rem] lg:h-full", !rtl && "-scale-x-100")}>
        <ScenePhoto src={`${PHOTOS}/lamp-dim.webp`} wide={`${PHOTOS}/lamp-dim-wide.webp`} className="object-[0%_100%]" />
        <div className="pack-light absolute inset-0" style={{ opacity: light }}>
          <ScenePhoto src={`${PHOTOS}/lamp.webp`} wide={`${PHOTOS}/lamp-wide.webp`} className="object-[0%_100%]" />
          <span className="pack-lit absolute -left-[24%] bottom-[8%] block aspect-square w-[90%] bg-[radial-gradient(50%_50%,rgb(255_170_70/.34),transparent)] lg:-left-[8%] lg:bottom-[4%] lg:w-[42%]" />
        </div>
      </div>

      <div className={cn("relative mx-auto flex min-h-[58rem] max-w-[96rem] flex-col px-5 pb-10 pt-16 [container-type:inline-size] lg:min-h-[max(46rem,56vw)] lg:px-16 lg:pb-20 lg:pt-24", rtl ? "text-right" : "text-left")}>
        <div className={cn("flex flex-1 flex-col lg:w-[41%]", rtl && "lg:ml-auto")}>
          <h2 className="font-bk-display text-[4.2rem] font-black leading-[1.15] lg:text-[8rem]">{heading}</h2>
          {hint && <p className="mt-1 text-lg font-semibold lg:mt-3 lg:text-2xl">{hint}</p>}
          <ul className="mt-6 lg:mt-10">
            {things.map((p) => {
              const on = packed.includes(p.id);
              const price = formatPriceParts(p.price, locale);
              return (
                <li key={p.id}>
                  <button type="button" aria-pressed={on} onClick={() => tick(p.id)} className={cn("pack-thing flex min-h-[3.75rem] w-full items-center gap-4 lg:min-h-[5.4rem] lg:gap-6", rtl && "flex-row-reverse", PRESSABLE)}>
                    <span className="pack-tick flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[2.5px] lg:h-11 lg:w-11" style={{ borderColor: on ? EMBER : "currentColor", backgroundColor: on ? EMBER : "transparent", color: on ? DUSK : undefined }}>
                      {on && <MaterialIcon name="check" className="text-xl font-bold lg:text-3xl" />}
                    </span>
                    <span className={cn("pack-name min-w-0 flex-1 text-balance font-bk-display font-black leading-[1.25]", rtl ? "text-right [direction:rtl]" : "text-left")} style={{ ["--fit" as string]: fit(p.name) }}>
                      {p.name}
                    </span>
                    <span className={cn("flex shrink-0 items-baseline gap-1.5 text-lg font-bold tabular-nums lg:text-2xl", rtl && "flex-row-reverse")}>
                      <bdi>{price.amount}</bdi>
                      <span className="text-[.7em] font-semibold">{price.currency}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className={cn("mt-auto flex w-[62%] flex-col gap-3 pt-10 lg:mt-12 lg:w-auto lg:flex-row lg:items-center lg:gap-10 lg:pt-0", rtl ? "self-end lg:flex-row-reverse" : "self-start")}>
            <p aria-live="polite" className={cn("transition-opacity duration-500", chosen.length === 0 && "opacity-0")}>
              <span className="block text-base font-semibold lg:text-lg">{formatPieces(chosen.length, locale)}</span>
              <span className={cn("flex items-baseline gap-2 font-bk-display text-[2.6rem] font-black leading-none tabular-nums lg:text-[4rem]", rtl && "flex-row-reverse")}>
                <bdi>{total.amount}</bdi>
                <span className="font-bk-body text-[.4em] font-semibold">{total.currency}</span>
              </span>
            </p>
            {added ? (
              <StoreLink href="/cart" className={cn("flex min-h-14 items-center justify-center gap-2 rounded-[1.1rem] px-6 text-lg font-bold", rtl && "flex-row-reverse", PRESSABLE)} style={{ backgroundColor: CREAM, color: DUSK }}>
                {say(locale, "صارن بالسلة، شوفها", "In your cart, see it")}
              </StoreLink>
            ) : (
              <button
                type="button"
                inert={chosen.length === 0}
                onClick={() => {
                  add(chosen);
                  setAdded(true);
                }}
                className={cn("flex min-h-14 items-center justify-center rounded-[1.1rem] px-6 text-lg font-bold transition-opacity duration-500", chosen.length === 0 && "opacity-0", PRESSABLE)}
                style={{ backgroundColor: EMBER, color: DUSK }}
              >
                {button}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
