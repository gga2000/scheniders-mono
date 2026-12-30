"use client";

// The page the menu button opens, shared by the five looks. On a phone it
// fills the screen: the departments in poster type beside a column of their
// photos, then the shop's own links, the languages and WhatsApp. On a computer
// it hangs from the header, the photos in a row. shop.css.ts paints it with
// the look's colours; the look brings `FIT_CSS` with its own styles.

import Image from "next/image";
import { useLayoutEffect, type CSSProperties, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { chromeString } from "../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../helpers/image";
import { LOCALE_LABELS, switchLocale } from "../../helpers/locale-switch";
import { WhatsAppIcon } from "../../helpers/primitives";
import { StoreLink } from "../../helpers/store-context";
import { whatsappDigits } from "../../helpers/whatsapp";
import type { DrawerCategory } from "../../site_header.drawer";
import { MenuCloseForReader, type NavLink } from "../../site_header.menu";
import { Fit, posterLines } from "../../helpers/fit";
import { isWideCutOut } from "./cutout";
import { kitWord } from "./words";

const MENU_CSS = `
.t1-menu{position:absolute;inset-inline:0;top:100%;z-index:20;height:calc(100dvh - var(--t1-menu-top));overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column}
.t1-menu-scrim{display:none}
.t1-menu a,.t1-menu button{display:flex;align-items:center}
.t1-menu-rooms{display:grid;grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(6.5rem,1fr);flex:0 1 calc(var(--n)*11rem)}
.t1-menu-rooms li,.t1-menu-rooms a{height:100%}
.t1-menu-word{--fit-max:3.5rem;flex:1;min-width:0;display:grid;align-content:center;padding-inline:1rem}
.t1-menu-photo{position:relative;flex:none;width:38%;height:100%;overflow:hidden}
.t1-menu-end{margin-top:auto;display:flex;flex-wrap:wrap;align-items:center}
@media (min-width:1024px){
.t1-menu{height:auto;max-height:calc(100dvh - var(--t1-menu-top));display:grid;grid-template:1fr auto/minmax(0,1fr) minmax(16rem,20rem)}
.t1-menu-scrim{display:block;position:absolute;inset-inline:0;top:100%;z-index:10;height:100dvh}
.t1-menu-rooms{grid-area:1/1/-1;grid-template-columns:repeat(var(--n),minmax(0,1fr));grid-auto-rows:auto}
.t1-menu-rooms a{flex-direction:column;align-items:stretch}
.t1-menu-word{--band:clamp(6.5rem,20svh,10rem);--fit-max:min(4rem,(var(--band) - 1.75rem)/var(--stack)/1.16);flex:none;order:1;height:var(--band);padding-inline:1.25rem}
.t1-menu-word:only-child{margin-top:auto}
.t1-menu-photo{width:auto;height:min(46svh,26rem)}
.t1-menu-photo img{transition:scale .9s cubic-bezier(.2,.7,.2,1)}
.t1-menu-rooms a:hover img{scale:1.05}
.t1-menu-links:only-of-type{grid-column:1/-1}
}
@media (prefers-reduced-motion:no-preference){
.t1-menu,.t1-menu-scrim{animation:t1-menu .32s cubic-bezier(.2,.7,.2,1)}
.t1-menu li{animation:t1-menu-in .45s cubic-bezier(.2,.7,.2,1) backwards;animation-delay:calc(var(--i) * 35ms)}
}
@keyframes t1-menu{from{opacity:0}}
@keyframes t1-menu-in{from{opacity:0;transform:translateY(1.25rem)}}
`.replace(/\n/g, "");

/** Letters in one line of a department's name. */
const WORD_LINE = 8;

interface LookMenuProps {
  id: string;
  onClose: () => void;
  sheetRef: RefObject<HTMLDivElement | null>;
  departments: DrawerCategory[];
  links: NavLink[];
  locale: LocaleCode;
  locales: readonly LocaleCode[];
  whatsapp?: string | null;
  /** The shop speaks to women. */
  her?: boolean;
}

/** Drawn inside the header while it is open. */
export function LookMenu({ id, onClose, sheetRef, departments, links, locale, locales, whatsapp, her }: LookMenuProps) {
  // The promo bar over the header scrolls away, so where the header ends on
  // the screen is only known when the menu opens. The page is locked from then.
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const header = sheet?.parentElement;
    if (sheet && header) sheet.style.setProperty("--t1-menu-top", `${header.getBoundingClientRect().bottom}px`);
  }, [sheetRef]);

  const others = locales.length > 1 ? locales.filter((l) => l !== locale) : [];
  const names = departments.map((c) => posterLines(c.label, WORD_LINE, 2));
  /** For a look that sets every department in one size. */
  const longest = Math.max(1, ...names.flat().map((line) => line.length));
  return (
    <>
      <style href="bk-t1-menu" precedence="bk-sections">
        {MENU_CSS}
      </style>
      <div aria-hidden="true" onClick={onClose} className="t1-menu-scrim" />
      <div id={id} ref={sheetRef} role="dialog" aria-modal="true" aria-label={chromeString("menu", locale)} className="t1-menu">
        {departments.length > 0 && (
          <ul className="t1-menu-rooms" data-few={departments.length < 3 || undefined} style={{ "--n": departments.length, "--longest": longest } as CSSProperties}>
            {departments.map((c, i) => (
              <li key={c.id} style={{ "--i": i, "--stack": names[i].length } as CSSProperties}>
                <StoreLink href={c.href} onClick={onClose} aria-label={c.label}>
                  <span className="t1-menu-word font-bk-display">
                    {names[i].map((line) => (
                      <Fit key={line} text={line} />
                    ))}
                  </span>
                  {c.image && (
                    <span className="t1-menu-photo" data-wide={isWideCutOut(c.image) || undefined}>
                      <Image src={c.image} alt="" fill sizes="(min-width: 1024px) 28vw, 60vw" unoptimized={!isOptimizableImageHost(c.image)} className="object-cover" />
                    </span>
                  )}
                </StoreLink>
              </li>
            ))}
          </ul>
        )}
        <ul className="t1-menu-links">
          {links.map((l, i) => (
            <li key={`${l.href}-${l.label}`} style={{ "--i": departments.length + i } as CSSProperties}>
              <StoreLink href={l.href} onClick={onClose} className={departments.length === 0 ? "font-bk-display" : "font-bk-body"}>
                {l.label}
              </StoreLink>
            </li>
          ))}
        </ul>
        {(others.length > 0 || whatsapp) && (
          <div className="t1-menu-end font-bk-body">
            {whatsapp && (
              <a href={`https://wa.me/${whatsappDigits(whatsapp)}`} target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon className="size-6" shadow={false} />
                {kitWord("message_us", locale, undefined, her)}
              </a>
            )}
            {others.length > 0 && (
              <span className="t1-menu-langs">
                {others.map((l) => (
                  <button key={l} type="button" lang={l} onClick={() => switchLocale(l)}>
                    {LOCALE_LABELS[l]}
                  </button>
                ))}
              </span>
            )}
          </div>
        )}
        <MenuCloseForReader locale={locale} onClose={onClose} />
      </div>
    </>
  );
}
