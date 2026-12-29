"use client";

import type { LookHeaderProps } from "../../types";
import { chromeString } from "../../../helpers/chrome-strings";
import { MaterialIcon } from "../../../helpers/primitives";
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
import { SELLA_SKIN_CSS } from "./skin.styles";
import { SELLA_CSS } from "./styles";

/** One pale round bar floating over the photos: menu, name, search, cart. */
export function SellaHeader(props: LookHeaderProps) {
  const chrome = useChrome(props);
  const { locale } = chrome;
  return (
    <>
      <LookStyle id="base" css={BASE_CSS} />
      <LookStyle id="menu" css={MENU_CSS} />
      <LookStyle id="product-page" css={PRODUCT_PAGE_CSS} />
      <LookStyle id="finding" css={FINDING_CSS} />
      <LookStyle id="ready-parts" css={READY_PARTS_CSS + KEPT_PAGE_CSS} />
      <LookStyle id="sella" css={SELLA_CSS + SELLA_SKIN_CSS} />
      <header className={cn("t4m-head", chrome.rtl && "[direction:rtl]")} data-t4-rtl={chrome.rtl || undefined}>
        <div className="t4m-bar">
          <button
            ref={chrome.toggleRef}
            type="button"
            className="t4m-icon"
            onClick={chrome.toggle}
            aria-label={chromeString("menu", locale)}
            aria-expanded={chrome.open}
            aria-controls={chrome.sheetId}
          >
            <MaterialIcon name="menu" className="text-3xl" />
          </button>
          <StoreLink href="/" className="t4m-mark">
            <Logo src={chrome.logo} name={chrome.name} />
          </StoreLink>
          <nav className="t4m-links">
            {chrome.links.map((l) => (
              <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
          {chrome.showSearch && (
            <StoreLink href="/search" className="t4m-icon" aria-label={chromeString("search", locale)}>
              <MaterialIcon name="search" className="text-2xl" />
            </StoreLink>
          )}
          {chrome.showCart && (
            <StoreLink href="/cart" className="t4m-cart" aria-label={chrome.cartLabel} data-bump={chrome.bump || undefined}>
              <MaterialIcon name="shopping_basket" className="text-2xl" />
              {chrome.count > 0 && <span>{chrome.count}</span>}
            </StoreLink>
          )}
        </div>
      </header>
      <MenuPanel chrome={chrome} className="t4m-menu" photos />
    </>
  );
}
