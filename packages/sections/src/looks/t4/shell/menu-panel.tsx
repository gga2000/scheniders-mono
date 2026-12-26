"use client";

import type { ReactNode } from "react";
import { chromeString } from "../../../helpers/chrome-strings";
import { LocaleSwitch } from "../../../helpers/locale-switch";
import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { Photo } from "./photo";
import { t4String } from "./strings";
import type { Chrome } from "./use-chrome";

interface MenuPanelProps {
  chrome: Chrome;
  className: string;
  /** Categories show their photos. */
  photos?: boolean;
  /** A picture between the links and the foot. */
  art?: ReactNode;
}

/** The full-screen menu of these looks: categories large, then the pages,
 *  search, WhatsApp and the language. Each look dresses it with its own
 *  class (`t4d-menu` …); the parts and the order are the same. */
export function MenuPanel({ chrome, className, photos = false, art }: MenuPanelProps) {
  if (!chrome.open) return null;
  const { locale, close } = chrome;
  return (
    <div
      id={chrome.sheetId}
      ref={chrome.sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={chromeString("menu", locale)}
      className={cn("t4-menu", chrome.rtl && "[direction:rtl]", className)}
    >
      <div className="t4-menu-top">
        <span className="t4-menu-name">{chrome.name}</span>
        <button type="button" onClick={close} aria-label={chromeString("close", locale)}>
          <MaterialIcon name="close" className="text-3xl" />
        </button>
      </div>
      <nav className="t4-menu-body">
        {chrome.categories.length > 0 && (
          <ul className="t4-menu-cats">
            {chrome.categories.map((c) => (
              <li key={c.id}>
                <StoreLink href={c.href} onClick={close}>
                  {photos && c.image && (
                    <span className="t4-menu-photo">
                      <Photo src={c.image} alt="" sizes="72px" />
                    </span>
                  )}
                  <span>{c.label}</span>
                  <bdi>{c.count}</bdi>
                </StoreLink>
              </li>
            ))}
          </ul>
        )}
        <ul className="t4-menu-links">
          {chrome.links.map((l) => (
            <li key={`${l.href}-${l.label}`}>
              <StoreLink href={l.href} onClick={close}>
                {l.label}
              </StoreLink>
            </li>
          ))}
          <li>
            <StoreLink href="/search" onClick={close}>
              {chromeString("search", locale)}
            </StoreLink>
          </li>
        </ul>
      </nav>
      {art}
      <div className="t4-menu-foot">
        {chrome.whatsappHref && (
          <a href={chrome.whatsappHref} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon className="h-5 w-5" shadow={false} />
            {t4String("whatsapp", locale)}
          </a>
        )}
        <LocaleSwitch locales={chrome.locales} current={locale} variant="row" />
      </div>
    </div>
  );
}
