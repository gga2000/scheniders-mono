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
import { useChrome } from "../shell/use-chrome";
import { SINIYA_SKIN_CSS } from "./skin.styles";
import { SINIYA_CSS } from "./styles";

/** Syrup running down from the top of every page, the name in the middle
 *  and the cart as a small plate with its count on it. */
export function SiniyaHeader(props: LookHeaderProps) {
  const chrome = useChrome(props);
  return (
    <>
      <LookStyle id="base" css={BASE_CSS} />
      <LookStyle id="menu" css={MENU_CSS} />
      <LookStyle id="product-page" css={PRODUCT_PAGE_CSS} />
      <LookStyle id="finding" css={FINDING_CSS} />
      <LookStyle id="ready-parts" css={READY_PARTS_CSS + KEPT_PAGE_CSS} />
      <LookStyle id="siniya" css={SINIYA_CSS + SINIYA_SKIN_CSS} />
      <header className={cn("t4s-head", chrome.rtl && "[direction:rtl]")} data-t4-rtl={chrome.rtl || undefined}>
        <div className="t4s-bar">
          <div className="t4s-start">
            <button
              ref={chrome.toggleRef}
              type="button"
              className="t4s-toggle"
              onClick={chrome.toggle}
              aria-label={chromeString("menu", chrome.locale)}
              aria-expanded={chrome.open}
              aria-controls={chrome.sheetId}
            >
              <i />
              <i />
              <i />
              <i />
            </button>
            <nav className="t4s-links">
              {chrome.links.map((l) => (
                <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                  {l.label}
                </StoreLink>
              ))}
            </nav>
          </div>
          <StoreLink href="/" className="t4s-mark">
            <Logo src={chrome.logo} name={chrome.name} />
          </StoreLink>
          {chrome.showCart && (
            <StoreLink href="/cart" className="t4s-cart" aria-label={chrome.cartLabel} data-bump={chrome.bump || undefined}>
              {chrome.count}
            </StoreLink>
          )}
        </div>
      </header>
      <MenuPanel chrome={chrome} className="t4s-menu" photos />
    </>
  );
}
