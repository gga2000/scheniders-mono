"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { StoreLink, useStoreBase } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { say } from "../shared";

/** Two photographed strips of the same six wells: full, and pressed out. */
const FULL = "/example-products/looks/t3_shelf/pills.webp";
const PRESSED = "/example-products/looks/t3_shelf/pops.webp";
const WELLS = 6;

const CSS = `
.well{background-size:${WELLS * 100}% 100%;background-repeat:no-repeat;transition:scale 200ms cubic-bezier(.3,1.5,.5,1),opacity 90ms linear}
.need:active .well{scale:.93}
@media (hover:hover){.need:hover .well{scale:1.05}}
.need[data-popped] .well-full{opacity:0}
@media (prefers-reduced-motion:reduce){.well{transition:none}}
`;

/** The counter's own search field, as large as the question over it. */
export function BigSearch({ locale, rtl }: { locale: LocaleCode; rtl: boolean }) {
  const base = useStoreBase();
  const placeholder = say(locale, "اسم المنتج", "Product name");
  return (
    <form action={`${base}/search`} method="get" role="search" className="mt-5 lg:mt-8">
      <label
        className={cn(
          "flex h-14 items-center gap-2 rounded-full bg-bk-surface pe-1.5 text-bk-ink ps-6 shadow-[0_18px_38px_-18px_rgb(16_33_77/0.55)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bk-primary lg:h-[4.5rem] lg:pe-2.5 lg:ps-8",
          rtl && "[direction:rtl]",
        )}
      >
        <input type="search" name="q" enterKeyHint="search" placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-bk-ink-soft lg:text-xl" />
        <button type="submit" aria-label={say(locale, "ابحث", "Search")} className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-bk-primary text-bk-on-primary lg:h-14 lg:w-14", PRESSABLE)}>
          <MaterialIcon name="search" className="text-2xl" />
        </button>
      </label>
    </form>
  );
}

export function BlisterCard({ heading, label, needs, rtl }: { heading: string; label: string; needs: { label: string; href: string }[]; rtl: boolean }) {
  const [popped, setPopped] = useState<number | null>(null);
  return (
    <nav aria-label={label} className="rounded-[1.75rem] bg-[#eceff5] shadow-[inset_0_1px_0_rgb(255_255_255/0.9),inset_0_0_0_1px_rgb(16_33_77/0.05),0_24px_48px_-28px_rgb(16_33_77/0.45)] lg:rounded-[2.25rem]">
      <style href="bk-blister-pack" precedence="bk-sections">{CSS}</style>
      {heading && <p className="px-4 pt-5 text-center text-sm font-medium text-bk-ink-soft lg:pt-7 lg:text-base">{heading}</p>}
      <ul className={cn("grid grid-cols-3 gap-y-1 px-2 pb-3 pt-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:px-6 lg:pb-6 lg:pt-4", rtl && "[direction:rtl]")}>
        {needs.map((n, i) => {
          const at = { backgroundPosition: `${((i % WELLS) / (WELLS - 1)) * 100}% 0` };
          return (
            <li key={n.href}>
              <StoreLink
                href={n.href}
                data-popped={popped === i ? "" : undefined}
                onClick={() => setPopped(i)}
                className="need flex flex-col items-center gap-1 pb-3 text-center outline-offset-[-4px]"
              >
                <span aria-hidden="true" className="relative block aspect-square w-[88%] max-w-36">
                  <span className="well absolute inset-0" style={{ ...at, backgroundImage: popped === i ? `url(${PRESSED})` : undefined }} />
                  <span className="well well-full absolute inset-0" style={{ ...at, backgroundImage: `url(${FULL})` }} />
                </span>
                <span className="text-[0.95rem] font-semibold leading-tight text-bk-ink lg:text-lg">{n.label}</span>
              </StoreLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
