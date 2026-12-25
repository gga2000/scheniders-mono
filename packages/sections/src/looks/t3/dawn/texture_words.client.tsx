"use client";

import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, say } from "../shared";

interface Item {
  label: string;
  body: string;
  image: string;
  dark: boolean;
  href: string;
}

const CSS = `
@keyframes texture-spread{from{clip-path:circle(0 at var(--x) var(--y))}to{clip-path:circle(150% at var(--x) var(--y))}}
.texture-top{animation:texture-spread 950ms cubic-bezier(.4,.1,.2,1) both}
@keyframes texture-word{from{opacity:0;translate:0 12px}}
.texture-word{animation:texture-word 520ms 120ms cubic-bezier(.2,.7,.2,1) both}
@media (prefers-reduced-motion:reduce){.texture-top,.texture-word{animation:none}}
`;

export function TextureWordsClient({ heading, items, locale }: { heading: string; items: Item[]; locale: LocaleCode }) {
  const [active, setActive] = useState(0);
  const [under, setUnder] = useState(0);
  const [at, setAt] = useState({ x: "50%", y: "50%" });
  const boxRef = useRef<HTMLElement>(null);
  const rtl = readsRtl(locale);
  const now = items[active];

  const spread = (i: number, e: MouseEvent<HTMLElement>) => {
    if (i === active) return;
    const box = boxRef.current?.getBoundingClientRect();
    const key = e.currentTarget.getBoundingClientRect();
    if (box) setAt({ x: `${Math.round(key.left + key.width / 2 - box.left)}px`, y: `${Math.round(key.top + key.width / 2 - box.top)}px` });
    setUnder(active);
    setActive(i);
  };

  return (
    <section ref={boxRef} className="relative isolate overflow-hidden transition-colors duration-700" style={{ color: now.dark ? "#fdf0e6" : "#2b1a14" }}>
      <style href="bk-texture-words" precedence="bk-sections">{CSS}</style>
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <FillPhoto src={items[under].image} sizes="100vw" />
        <div key={active} className={cn("absolute inset-0", under !== active && "texture-top")} style={{ "--x": at.x, "--y": at.y } as CSSProperties}>
          <FillPhoto src={now.image} sizes="100vw" />
        </div>
      </div>
      <div className={cn("mx-auto flex min-h-[42rem] max-w-[80rem] flex-col justify-between px-6 py-9 lg:min-h-[46rem] lg:px-8 lg:py-16", rtl ? "items-end text-right" : "items-start text-left")}>
        <div key={active} className={cn("texture-word", rtl && "[direction:rtl]")}>
          <h2 className="text-base font-medium">{heading}</h2>
          <p aria-live="polite">
            <span className="mt-1 block font-bk-display text-[3.4rem] font-semibold leading-[1.25] lg:text-[6.5rem]">{now.label}</span>
            <span className="block max-w-[17rem] text-pretty leading-relaxed lg:max-w-sm lg:text-xl">{now.body}</span>
          </p>
        </div>
        <div className={cn("flex w-full items-end justify-between gap-5", rtl && "flex-row-reverse")}>
          {/* The other textures, as little samples to touch. */}
          <ul className={cn("flex gap-4", rtl && "flex-row-reverse")}>
            {items.map((it, i) => (
              <li key={it.label}>
                <button type="button" aria-pressed={i === active} onClick={(e) => spread(i, e)} className={cn("flex w-16 flex-col items-center gap-1.5 text-sm font-medium lg:w-20 lg:text-base", PRESSABLE)}>
                  <span className={cn("relative block aspect-square w-full overflow-hidden rounded-full border-[3px] transition-[border-color] duration-bk-base", i === active ? "border-current" : "border-[#fdf0e6]/80")}>
                    <FillPhoto src={it.image} sizes="80px" />
                  </span>
                  {it.label}
                </button>
              </li>
            ))}
          </ul>
          {now.href && (
            <StoreLink
              href={now.href}
              aria-label={say(locale, `شوفي ${now.label}`, `See ${now.label}`)}
              className={cn("mb-7 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#fdf0e6] text-[#2b1a14]", PRESSABLE)}
            >
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}
