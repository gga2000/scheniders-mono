"use client";

// What is on the laptop's screen: a line, the folders, and the window a
// folder opens. Everything is sized by the screen it stands on.

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FillPhoto, LookPrice, type SlimProduct } from "../../t3/shared";
import { Name } from "../name";
import { say } from "../say";
import { clock, useNow } from "../clock";
import type { Folder, FolderKind } from "./folders";

export const DESKTOP_CSS = `
.desk-folder{animation:desk-pop 460ms cubic-bezier(.2,1.5,.4,1) backwards;animation-delay:calc(1500ms + var(--i)*90ms)}
.desk-folder .desk-shape{transition:translate 220ms cubic-bezier(.2,1.4,.4,1),filter 220ms}
.desk-folder:is([data-under],:focus-visible) .desk-shape{translate:0 -6%;filter:brightness(1.16)}
.desk-window{animation:desk-window 340ms cubic-bezier(.2,.9,.25,1) backwards}
.desk-key[data-under]{background:rgb(10 31 176/.14)}
.desk-item .desk-photo{transition:scale 260ms cubic-bezier(.2,.9,.25,1)}
.desk-item[data-under] .desk-photo{scale:1.04}
@keyframes desk-pop{from{opacity:0;scale:.6}}
@keyframes desk-window{from{opacity:0;scale:.7;translate:0 14%}}
@media (prefers-reduced-motion:reduce){.desk-folder,.desk-window{animation:none}}
`;

const ICONS: Record<FolderKind, string> = { study: "menu_book", work: "work", design: "brush", games: "sports_esports", other: "laptop_mac" };

/** Fewer folders leave each name more room. */
const ROOM: Record<number, string> = { 1: "60cqw", 2: "32cqw", 3: "26cqw" };

export function Desktop({ shop, line, folders, locale }: { shop: string; line: string; folders: Folder[]; locale: LocaleCode }) {
  const [at, setAt] = useState<number | null>(null);
  const open = at === null ? undefined : folders[at];
  const now = useNow();
  const rtl = readsRtl(locale);
  return (
    <div className={cn("absolute inset-0 bg-[linear-gradient(165deg,#ffffff,#d5e0ff)] text-[#0a1a8c]", rtl && "[direction:rtl]")}>
      <div className="flex h-[7.4cqw] items-center justify-between bg-[#f7f9ff]/70 px-[2.6cqw] text-[3.3cqw] font-semibold leading-none">
        <span translate="no" className="min-w-0 font-bold leading-[1.7]">
          <Name locale={locale}>{shop}</Name>
        </span>
        <span className="flex items-center gap-[2cqw] [direction:ltr]">
          <span aria-hidden="true" className="relative h-[2.7cqw] w-[5.2cqw] rounded-[.7cqw] border-[.35cqw] border-current p-[.35cqw]">
            <span className="block h-full w-3/4 rounded-[.25cqw] bg-current" />
          </span>
          <span className="tabular-nums">{clock(now)}</span>
        </span>
      </div>
      <div inert={open !== undefined} className="flex h-[calc(100%-7.4cqw)] flex-col items-center justify-center gap-[4.6cqw] pb-[2cqw]">
        <p className="font-bk-display text-[7.6cqw] font-black leading-none lg:text-[6.4cqw]">{line}</p>
        <ul className="flex justify-center gap-[2.4cqw]">
          {folders.map((f, i) => (
            <li key={i}>
              <button type="button" onClick={() => setAt(i)} className="desk-folder flex flex-col items-center gap-[1.6cqw]" style={{ "--i": i, width: ROOM[folders.length] ?? "20cqw" } as React.CSSProperties}>
                <span aria-hidden="true" className="desk-shape relative block h-[12.6cqw] w-[16.5cqw]">
                  <span className="absolute left-0 top-0 h-1/2 w-[46%] rounded-t-[1.6cqw] bg-[#1a35d8]" />
                  <span className="absolute inset-x-0 bottom-0 top-[13%] flex items-center justify-center rounded-[1.9cqw] rounded-tl-none bg-[linear-gradient(170deg,#3a5bff,#1228c4)] text-[#f7f9ff] shadow-[0_1.4cqw_3cqw_-1.2cqw_rgb(10_26_140/.7)]">
                    <MaterialIcon name={ICONS[f.kind]} className="!text-[7cqw]" />
                  </span>
                </span>
                <span className="line-clamp-2 max-w-full text-balance text-center text-[4.5cqw] font-bold leading-tight lg:text-[4cqw]">{f.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {open && <Window folder={open} onClose={() => setAt(null)} locale={locale} />}
    </div>
  );
}

function Window({ folder, onClose, locale }: { folder: Folder; onClose: () => void; locale: LocaleCode }) {
  return (
    <div role="dialog" aria-label={folder.label} className="desk-window absolute inset-x-[2.2cqw] bottom-[2.2cqw] top-[5.2cqw] flex flex-col overflow-hidden rounded-[2.6cqw] bg-[#f7f9ff] shadow-[0_3cqw_9cqw_-2cqw_rgb(6_18_110/.65)]">
      <div className="flex min-h-[9.4cqw] items-center gap-[1cqw] border-b border-[#0a1fb0]/15 ps-[3.4cqw]">
        <Name locale={locale} className="min-w-0 flex-1 font-bk-display text-[5.2cqw] font-black leading-[1.6] lg:text-[4.2cqw]">{folder.label}</Name>
        <button type="button" onClick={onClose} aria-label={say(locale, "سد النافذة", "Close the window", "پەنجەرەکە دابخە")} className="desk-key flex min-h-[9.4cqw] w-[13cqw] items-center justify-center">
          <MaterialIcon name="close" className="!text-[5.6cqw] lg:!text-[4.4cqw]" />
        </button>
      </div>
      {folder.products.length === 1 ? (
        <Alone product={folder.products[0]} locale={locale} />
      ) : (
        <ul data-row="" className={cn("hide-scrollbar my-auto flex gap-[2.6cqw] overflow-x-auto px-[3cqw] py-[1cqw]", folder.products.length === 2 && "justify-center")}>
          {folder.products.map((p) => (
            <li key={p.id} className="w-[28.5cqw] shrink-0">
              <StoreLink href={p.href} className="desk-item block text-start">
                <span className="desk-photo relative block aspect-[4/3] overflow-hidden rounded-[1.8cqw] bg-[#dbe4ff]">{p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 180px, 110px" />}</span>
                <Name locale={locale} className="mt-[1.4cqw] [--lines:2] text-[3.7cqw] font-semibold leading-tight lg:text-[3cqw]">{p.name}</Name>
                <LookPrice product={{ price: p.price, compare_at_price: null }} locale={locale} className="font-bk-display text-[4.8cqw] font-black leading-tight lg:text-[3.9cqw]" />
              </StoreLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The only one in its folder takes the whole window. */
function Alone({ product: p, locale }: { product: SlimProduct; locale: LocaleCode }) {
  return (
    <StoreLink href={p.href} className="desk-item flex min-h-0 flex-1 items-stretch gap-[4cqw] p-[3cqw] text-start">
      <span className="desk-photo relative block w-[42cqw] shrink-0 overflow-hidden rounded-[1.8cqw] bg-[#dbe4ff]">{p.image && <FillPhoto src={p.image} sizes="(min-width:1024px) 260px, 150px" />}</span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-[1cqw]">
        <Name locale={locale} className="[--lines:2] text-[4.7cqw] font-bold leading-tight lg:text-[4cqw]">{p.name}</Name>
        <LookPrice product={{ price: p.price, compare_at_price: null }} locale={locale} className="font-bk-display text-[7.4cqw] font-black leading-tight lg:text-[6.4cqw]" />
        <span className="mt-[1cqw] flex min-h-[9cqw] w-fit items-center rounded-full bg-[#0b21b8] px-[5cqw] text-[4cqw] font-bold text-[#f7f9ff] lg:text-[3.2cqw]">{say(locale, "شوفه", "See it", "بیبینە")}</span>
      </span>
    </StoreLink>
  );
}
