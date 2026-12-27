"use client";

import type { LookHeaderProps } from "../../types";
import { chromeString } from "../../../helpers/chrome-strings";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { BASE_CSS } from "../shell/base.styles";
import { FINDING_CSS } from "../shell/finding.styles";
import { KEPT_PAGE_CSS } from "../shell/kept-page.styles";
import { Logo } from "../shell/logo";
import { LookStyle } from "../shell/look-style";
import { MENU_CSS } from "../shell/menu.styles";
import { MenuPanel } from "../shell/menu-panel";
import { PRODUCT_PAGE_CSS } from "../shell/product-page.styles";
import { READY_PARTS_CSS } from "../shell/ready-parts.styles";
import { t4String } from "../shell/strings";
import { useChrome } from "../shell/use-chrome";
import { useMood } from "./mood-store";
import { WARDA_SKIN_CSS } from "./skin.styles";
import { WARDA_CSS } from "./styles";

/** The name in the middle on the colour of the bouquet under it; the menu
 *  and the cart are words. */
export function WardaHeader(props: LookHeaderProps) {
  const chrome = useChrome(props);
  const mood = useMood((s) => s.mood);
  return (
    <>
      <LookStyle id="base" css={BASE_CSS} />
      <LookStyle id="menu" css={MENU_CSS} />
      <LookStyle id="product-page" css={PRODUCT_PAGE_CSS} />
      <LookStyle id="finding" css={FINDING_CSS} />
      <LookStyle id="ready-parts" css={READY_PARTS_CSS + KEPT_PAGE_CSS} />
      <LookStyle id="warda" css={WARDA_CSS + WARDA_SKIN_CSS} />
      <header className={cn("t4w-head", chrome.rtl && "[direction:rtl]")} data-t4-rtl={chrome.rtl || undefined} data-mood={mood ?? undefined}>
        <div className="t4w-bar">
          <div className="t4w-start">
            <button
              ref={chrome.toggleRef}
              type="button"
              className="t4w-toggle"
              onClick={chrome.toggle}
              aria-expanded={chrome.open}
              aria-controls={chrome.sheetId}
            >
              {chromeString("menu", chrome.locale)}
            </button>
            <nav className="t4w-links">
              {chrome.links.map((l) => (
                <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                  {l.label}
                </StoreLink>
              ))}
            </nav>
          </div>
          <StoreLink href="/" className="t4w-mark">
            <Logo src={chrome.logo} name={chrome.name} />
          </StoreLink>
          {chrome.showCart && (
            <StoreLink href="/cart" className="t4w-cart" aria-label={chrome.cartLabel} data-bump={chrome.bump || undefined}>
              {t4String("basket", chrome.locale)} <b>{chrome.count}</b>
            </StoreLink>
          )}
        </div>
      </header>
      <MenuPanel chrome={chrome} className="t4w-menu" />
    </>
  );
}
