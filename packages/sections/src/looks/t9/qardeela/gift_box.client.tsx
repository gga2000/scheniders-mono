"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPieces, formatPriceParts } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, say, type SlimProduct } from "../../t3/shared";
import { useAddProducts } from "../../t3/use-add";
import { largestType } from "../../t6/type-size";
import { FITS, packed } from "./packing";

const PHOTOS = "/example-products/looks/t9_qardeela";

const CSS = `
.box-photo{-webkit-mask-image:linear-gradient(transparent 4%,#000 9%,#000 94%,transparent);mask-image:linear-gradient(transparent 4%,#000 9%,#000 94%,transparent)}
@media (min-width:1024px){.box-photo{-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}}
.box-inside{container-type:size}
.box-thing{width:50cqw;translate:calc(var(--x)*100cqw - 50%) calc(var(--y)*100cqh - 50%);scale:var(--s);rotate:var(--r);transition:translate 420ms cubic-bezier(.2,.9,.3,1.1),scale 420ms cubic-bezier(.2,.9,.3,1.1),rotate 420ms;animation:box-drop 460ms cubic-bezier(.3,0,.5,1) both}
@keyframes box-drop{0%{opacity:0;transform:scale(1.7)}70%{opacity:1;transform:scale(.95)}100%{transform:none}}
.box-lid{animation:box-lid 640ms cubic-bezier(.45,0,.5,1) both}
@keyframes box-lid{0%{opacity:0;transform:translate(9%,-46%) rotate(9deg) scale(1.22)}30%{opacity:1}72%{transform:rotate(-1.2deg) scale(1.02)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.box-thing{transition:none;animation:none}.box-lid{animation:none}}
`;

export function GiftBoxClient({ heading, hint, button, things, locale }: { heading: string; hint: string; button: string; things: SlimProduct[]; locale: LocaleCode }) {
  const [inside, setInside] = useState<readonly string[]>([]);
  const [closed, setClosed] = useState(false);
  const add = useAddProducts();
  const rtl = readsRtl(locale);
  const chosen = inside.flatMap((id) => things.find((p) => p.id === id) ?? []);
  const lies = packed(chosen.length);
  const total = formatPriceParts(chosen.reduce((sum, p) => sum + p.price, 0), locale);
  const full = chosen.length >= FITS;

  const toggle = (id: string) => {
    setClosed(false);
    setInside((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length < FITS ? [...now, id] : now));
  };

  return (
    <section data-gift-box={chosen.length} className="relative select-none overflow-hidden bg-[#0a4a39] text-[#fdf6dc]">
      <style href="bk-gift-box" precedence="bk-sections">{CSS}</style>
      <div className={cn("mx-auto max-w-[100rem] lg:grid lg:grid-cols-[minmax(0,.92fr)_minmax(0,1fr)] lg:items-stretch", !rtl && "lg:grid-cols-[minmax(0,1fr)_minmax(0,.92fr)]")}>
        <div className={cn("px-4 pb-1 pt-12 text-center lg:hidden")}>
          <Title heading={heading} hint={hint} />
        </div>
        <div className={cn("relative aspect-[1080/1300] overflow-hidden lg:aspect-auto lg:min-h-[46rem]", !rtl && "lg:order-last")}>
          <div className="box-photo absolute left-1/2 top-1/2 aspect-[1080/1440] w-full -translate-x-1/2 -translate-y-1/2 lg:h-[104%] lg:w-auto">
            <FillPhoto src={`${PHOTOS}/box-top.webp`} sizes="(min-width:1024px) 48vw, 100vw" />
            <ul className="box-inside absolute bottom-[13%] left-[15.5%] right-[15%] top-[13%]">
              {chosen.map((p, i) => (
                <li
                  key={p.id}
                  className="box-thing absolute left-0 top-0 aspect-[4/5] overflow-hidden rounded-[.55rem] bg-[#eef4e4] shadow-[0_8px_16px_rgb(0_24_14/.55)] lg:rounded-[.8rem]"
                  style={{ ["--x" as string]: lies[i].x, ["--y" as string]: lies[i].y, ["--s" as string]: lies[i].w * 2, ["--r" as string]: `${lies[i].turn}deg` }}
                >
                  {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 22vw, 48vw" />}
                </li>
              ))}
            </ul>
            {closed && (
              <div aria-hidden="true" className="box-lid absolute left-[8.2%] top-[7.8%] h-[84.8%] w-[82.6%] drop-shadow-[0_18px_22px_rgb(0_20_12/.6)]">
                <FillPhoto src={`${PHOTOS}/lid-top.webp`} sizes="(min-width:1024px) 40vw, 83vw" className="rounded-[.4rem] object-fill" />
              </div>
            )}
          </div>
        </div>
        <div className="relative min-w-0 lg:flex lg:flex-col lg:justify-center lg:px-14 lg:py-16">
          <div className={cn("hidden lg:block", rtl ? "text-right" : "text-left")}>
            <Title heading={heading} hint={hint} />
          </div>
          <ul className={cn("flex snap-x gap-3 overflow-x-auto px-4 pb-2 pt-4 [scrollbar-width:none] lg:mt-10 lg:grid lg:grid-cols-4 lg:gap-x-5 lg:gap-y-7 lg:overflow-visible lg:px-0", rtl && "[direction:rtl]")}>
            {things.map((p) => {
              const on = inside.includes(p.id);
              return (
                <li key={p.id} className="w-[7rem] shrink-0 snap-start lg:w-auto">
                  <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => toggle(p.id)} className={cn("block w-full text-center disabled:opacity-40", PRESSABLE)}>
                    <span className={cn("relative block aspect-square overflow-hidden rounded-[1rem] bg-[#eef4e4] transition-shadow duration-200 lg:rounded-[1.25rem]", on && "shadow-[0_0_0_4px_#fdf6dc]")}>
                      {p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 11vw, 112px" />}
                      <span className={cn("absolute inset-0 flex items-center justify-center bg-[rgb(0_40_24/.5)] transition-opacity duration-200", !on && "opacity-0")}>
                        <MaterialIcon name="check" className="text-5xl" />
                      </span>
                    </span>
                    <span className={cn("mt-2 line-clamp-1 text-[.95rem] font-semibold leading-snug lg:text-lg", rtl && "[direction:rtl]")}>{p.name}</span>
                    <LookPrice product={{ price: p.price, compare_at_price: null }} locale={locale} className="justify-center font-bk-display text-lg font-black leading-snug lg:text-2xl" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className={cn("flex min-h-[6.75rem] items-center justify-between gap-4 px-4 pb-8 pt-4 lg:mt-8 lg:min-h-0 lg:justify-start lg:gap-10 lg:p-0", rtl && "flex-row-reverse")}>
            <p aria-live="polite" className={cn("shrink-0 transition-opacity duration-300", rtl ? "text-right" : "text-left", chosen.length === 0 && "opacity-0")}>
              <span className="block text-sm font-bold lg:text-lg">{full ? say(locale, "انترست العلبة", "The box is full") : formatPieces(chosen.length, locale)}</span>
              <span className={cn("flex items-baseline gap-1.5 font-bk-display text-[2.1rem] font-black leading-none tabular-nums lg:text-6xl", rtl && "flex-row-reverse")}>
                <bdi>{total.amount}</bdi>
                <span className="font-bk-body text-[.42em] font-bold">{total.currency}</span>
              </span>
            </p>
            {closed ? (
              <StoreLink href="/cart" className={cn("flex min-h-14 items-center justify-center rounded-full bg-[#fdf6dc] px-6 text-center text-lg font-bold leading-tight text-[#06351f] lg:min-h-16 lg:px-10 lg:text-xl", PRESSABLE)}>
                {say(locale, "صارت بالسلة، شوفها", "In your cart, see it")}
              </StoreLink>
            ) : (
              <button
                type="button"
                inert={chosen.length === 0}
                onClick={() => {
                  add(chosen);
                  setClosed(true);
                }}
                className={cn("min-h-14 rounded-full bg-[#fdf6dc] px-6 text-lg font-bold leading-tight text-[#06351f] transition-opacity duration-300 lg:min-h-16 lg:px-10 lg:text-xl", chosen.length === 0 && "opacity-0", PRESSABLE)}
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

function Title({ heading, hint }: { heading: string; hint: string }) {
  return (
    <>
      <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display font-black leading-[1.2] [--high:7.5rem] [--wide:88vw] lg:[--high:13rem] lg:[--wide:42vw]" style={{ fontSize: largestType(heading, { wide: "var(--wide)", high: "var(--high)", leading: 1.2, stretch: 1 }) }}>
        {heading}
      </h2>
      {hint && <p data-i18n-field="body_i18n" className="mt-1 text-lg font-bold lg:mt-3 lg:text-3xl">{hint}</p>}
    </>
  );
}
