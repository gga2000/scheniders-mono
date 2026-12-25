"use client";

// The bar every t5 look opens with, in the colour of its opening photo, and
// the foot it ends on, where the shop's name is the largest thing on the
// page. The parts and the menu come from the shell of the t4 looks.

import type { CSSProperties, ReactNode } from "react";
import { chromeString } from "../../helpers/chrome-strings";
import { MaterialIcon, WhatsAppIcon } from "../../helpers/primitives";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";
import { BASE_CSS } from "../t4/shell/base.styles";
import { FINDING_CSS } from "../t4/shell/finding.styles";
import { FooterExtras } from "../t4/shell/footer-extras";
import { footerData } from "../t4/shell/footer-data";
import { Logo } from "../t4/shell/logo";
import { LookStyle } from "../t4/shell/look-style";
import { MENU_CSS } from "../t4/shell/menu.styles";
import { MenuPanel } from "../t4/shell/menu-panel";
import { PRODUCT_PAGE_CSS } from "../t4/shell/product-page.styles";
import { ShopName } from "../t4/shell/shop-name";
import { t4String } from "../t4/shell/strings";
import { useChrome } from "../t4/shell/use-chrome";
import type { LookFooterProps, LookHeaderProps } from "../types";
import { CHROME_CSS } from "./chrome.styles";
import { wayOf } from "./hero";
import { Art } from "./scene";
import { SKIN_CSS } from "./skin.styles";

interface BarProps extends LookHeaderProps {
  look: string;
  /** The look's own rules for the pages it does not draw itself. */
  css: string;
  /** The page is dark: forms and sums lie on a light sheet. */
  dark?: boolean;
  /** The look's own picture, between the links of the menu and its foot. */
  menuArt: ReactNode;
}

/** A tall photo for the menu. What it shows begins `from` vw below its top;
 *  the wall above that runs up behind the links. */
export function MenuPhoto({ src, from }: { src: string; from: number }) {
  return (
    <div className="t5-menu-photo" style={{ "--from": `${from}vw` } as CSSProperties}>
      <Art tall={src} eager />
    </div>
  );
}

export function Bar({ look, css, dark = false, menuArt, ...props }: BarProps) {
  const chrome = useChrome(props);
  const { locale } = chrome;
  return (
    <>
      <LookStyle id="base" css={BASE_CSS} />
      <LookStyle id="menu" css={MENU_CSS} />
      <LookStyle id="product-page" css={PRODUCT_PAGE_CSS} />
      <LookStyle id="finding" css={FINDING_CSS} />
      <LookStyle id="t5" css={CHROME_CSS + SKIN_CSS} />
      <LookStyle id={`t5-${look}`} css={css} />
      <header className={cn("t5-head", wayOf(chrome.rtl))} data-look={look} data-dark={dark || undefined} data-t4-rtl={chrome.rtl || undefined}>
        <div className="t5-bar">
          <button
            ref={chrome.toggleRef}
            type="button"
            className="t5-icon t5-toggle"
            onClick={chrome.toggle}
            aria-label={chromeString("menu", locale)}
            aria-expanded={chrome.open}
            aria-controls={chrome.sheetId}
          >
            <MaterialIcon name="menu" className="text-3xl" />
          </button>
          <StoreLink href="/" className="t5-mark">
            <Logo src={chrome.logo} name={chrome.name} />
          </StoreLink>
          <nav className="t5-links">
            {chrome.links.map((l) => (
              <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
          <div className="t5-tools">
            {chrome.showSearch && (
              <StoreLink href="/search" className="t5-icon" aria-label={chromeString("search", locale)}>
                <MaterialIcon name="search" className="text-[1.7rem]" />
              </StoreLink>
            )}
            {chrome.showCart && (
              <StoreLink href="/cart" className="t5-icon t5-cart" aria-label={chrome.cartLabel} data-bump={chrome.bump || undefined}>
                <MaterialIcon name="shopping_bag" className="text-[1.6rem]" />
                {chrome.count > 0 && <span>{chrome.count}</span>}
              </StoreLink>
            )}
          </div>
        </div>
      </header>
      <MenuPanel
        chrome={chrome}
        className="t5-menu"
        photos
        art={
          <div className="t5-menu-art" aria-hidden="true">
            {menuArt}
          </div>
        }
      />
    </>
  );
}

interface FootProps extends LookFooterProps {
  /** Draws the name some other way than as plain letters. */
  drawName?: (name: string) => ReactNode;
  /** Behind or above the words. */
  art?: ReactNode;
}

export function Foot({ drawName, art, ...props }: FootProps) {
  const f = footerData(props);
  return (
    <footer className={cn("t5-foot", wayOf(f.rtl))}>
      {art}
      <div className="t5-foot-in">
        {drawName ? drawName(f.name) : <ShopName as="h2" place="foot" name={f.name} />}
        <div className="t5-foot-row">
          <div className="t5-foot-reach">
            {f.tagline && <p className="t5-foot-say">{f.tagline}</p>}
            {f.whatsappHref && (
              <a href={f.whatsappHref} target="_blank" rel="noopener noreferrer" className="t5-foot-wa">
                <WhatsAppIcon className="h-5 w-5" shadow={false} />
                {t4String("whatsapp", f.locale)}
              </a>
            )}
            {f.phone && (
              <a href={f.phone.href} className="t5-foot-tel">
                <bdi>{f.phone.text}</bdi>
              </a>
            )}
            {f.address.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <div className="t5-foot-cols">
            {f.columns.map((col) => (
              <div key={col.heading}>
                <h3>{col.heading}</h3>
                {col.links.map((l) => (
                  <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                    {l.label}
                  </StoreLink>
                ))}
              </div>
            ))}
          </div>
        </div>
        <FooterExtras data={f} />
        <p className="t5-foot-rights">{f.rights}</p>
      </div>
    </footer>
  );
}
