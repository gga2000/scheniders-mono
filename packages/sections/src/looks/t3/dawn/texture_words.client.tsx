"use client";

import { useRef, useState, type MouseEvent } from "react";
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
.texture-top{animation:texture-spread 900ms cubic-bezier(.3,.1,.2,1) both}
@media (prefers-reduced-motion:reduce){.texture-top{animation:none}}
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
    if (box) {
      const x = e.clientX || key.left + key.width / 2;
      const y = e.clientY || key.top + key.height / 2;
      setAt({ x: `${Math.round(x - box.left)}px`, y: `${Math.round(y - box.top)}px` });
    }
    setUnder(active);
    setActive(i);
  };

  return (
    <section
      ref={boxRef}
      className="relative isolate overflow-hidden transition-colors duration-700"
      style={{ color: now.dark ? "#fbeadf" : "#3a1838" }}
    >
      <style href="bk-texture-words" precedence="bk-sections">{CSS}</style>
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <FillPhoto src={items[under].image} sizes="100vw" />
        <div
          key={active}
          className={cn("absolute inset-0", under !== active && "texture-top")}
          style={{ "--x": at.x, "--y": at.y } as React.CSSProperties}
        >
          <FillPhoto src={now.image} sizes="100vw" />
        </div>
      </div>
      <div className={cn("mx-auto flex min-h-[38rem] max-w-6xl flex-col justify-between gap-10 px-6 py-10 lg:min-h-[44rem] lg:px-8 lg:py-16", rtl ? "items-end text-right" : "items-start text-left")}>
        <h2 className="text-lg font-semibold">{heading}</h2>
        <ul className={cn("flex flex-col", rtl ? "items-end" : "items-start")}>
          {items.map((it, i) => (
            <li key={it.label}>
              <button
                type="button"
                aria-pressed={i === active}
                onClick={(e) => spread(i, e)}
                className="block py-1 font-bk-display text-[clamp(4.2rem,21vw,10rem)] font-medium leading-[1.12] transition-opacity duration-500"
                style={{ opacity: i === active ? 1 : 0.38 }}
              >
                {it.label}
              </button>
            </li>
          ))}
        </ul>
        <div className={cn("flex min-h-24 w-full items-end justify-between gap-5", rtl && "flex-row-reverse")}>
          <p aria-live="polite" className="max-w-[16rem] text-pretty text-base font-medium leading-relaxed lg:max-w-sm lg:text-lg">
            {now.body}
          </p>
          {now.href && (
            <StoreLink
              href={now.href}
              aria-label={say(locale, `شوفي ${now.label}`, `See ${now.label}`)}
              className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-current", PRESSABLE)}
            >
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}
