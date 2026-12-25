"use client";

// The full page the menu button opens, shared by the five looks: the
// departments as large words with a photo each, then the shop's own links,
// the languages and WhatsApp. Each look's skin paints it (`.t1-menu`).

import Image from "next/image";
import type { RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { chromeString } from "../../helpers/chrome-strings";
import { isOptimizableImageHost } from "../../helpers/image";
import { LOCALE_LABELS, switchLocale } from "../../helpers/locale-switch";
import { WhatsAppIcon } from "../../helpers/primitives";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";
import { whatsappDigits } from "../../helpers/whatsapp";
import type { DrawerCategory } from "../../site_header.drawer";
import { MenuCloseForReader, type NavLink } from "../../site_header.menu";

export const MENU_CSS = `
.t1-menu{position:absolute;inset-inline:0;top:100%;z-index:20;height:calc(100dvh - 100%);overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column}
.t1-menu ul{display:grid}
.t1-menu a,.t1-menu button{display:flex;align-items:center}
.t1-menu-photo{position:relative;flex:none;overflow:hidden}
.t1-menu-word{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.t1-menu-end{margin-top:auto;display:flex;flex-wrap:wrap;align-items:center}
@media (prefers-reduced-motion:no-preference){
.t1-menu{animation:t1-menu .32s cubic-bezier(.2,.7,.2,1)}
.t1-menu li{animation:t1-menu-in .45s cubic-bezier(.2,.7,.2,1) backwards;animation-delay:calc(var(--i) * 35ms)}
}
@keyframes t1-menu{from{opacity:0}}
@keyframes t1-menu-in{from{opacity:0;transform:translateY(1.25rem)}}
`.replace(/\n/g, "");

interface LookMenuProps {
  id: string;
  open: boolean;
  onClose: () => void;
  sheetRef: RefObject<HTMLDivElement | null>;
  departments: DrawerCategory[];
  links: NavLink[];
  locale: LocaleCode;
  locales: readonly LocaleCode[];
  whatsapp?: string | null;
  whatsappLabel: string;
  className?: string;
}

export function LookMenu({ id, open, onClose, sheetRef, departments, links, locale, locales, whatsapp, whatsappLabel, className }: LookMenuProps) {
  if (!open) return null;
  const others = locales.length > 1 ? locales.filter((l) => l !== locale) : [];
  return (
    <div id={id} ref={sheetRef} role="dialog" aria-modal="true" aria-label={chromeString("menu", locale)} className={cn("t1-menu", className)}>
      <style href="bk-t1-menu" precedence="bk-sections">
        {MENU_CSS}
      </style>
      {departments.length > 0 && (
        <ul className="t1-menu-rooms">
          {departments.map((c, i) => (
            <li key={c.id} style={{ "--i": i } as React.CSSProperties}>
              <StoreLink href={c.href} onClick={onClose}>
                <span className="t1-menu-word font-bk-display">{c.label}</span>
                {c.image && (
                  <span className="t1-menu-photo">
                    <Image src={c.image} alt="" fill sizes="(min-width: 1024px) 25vw, 120px" unoptimized={!isOptimizableImageHost(c.image)} className="object-cover" />
                  </span>
                )}
              </StoreLink>
            </li>
          ))}
        </ul>
      )}
      <ul className="t1-menu-links">
        {links.map((l, i) => (
          <li key={`${l.href}-${l.label}`} style={{ "--i": departments.length + i } as React.CSSProperties}>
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
              {whatsappLabel}
            </a>
          )}
          {others.map((l) => (
            <button key={l} type="button" lang={l} onClick={() => switchLocale(l)}>
              {LOCALE_LABELS[l]}
            </button>
          ))}
        </div>
      )}
      <MenuCloseForReader locale={locale} onClose={onClose} />
    </div>
  );
}
