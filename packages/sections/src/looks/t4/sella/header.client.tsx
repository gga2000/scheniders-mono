"use client";

import type { LookHeaderProps } from "../../types";
import { chromeString } from "../../../helpers/chrome-strings";
import { MaterialIcon } from "../../../helpers/primitives";
import { souqString } from "../../../helpers/souq-strings";
import { StoreLink, useStoreBase } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { BASE_CSS } from "../shell/base.styles";
import { Logo } from "../shell/logo";
import { LookStyle } from "../shell/look-style";
import { MENU_CSS } from "../shell/menu.styles";
import { MenuPanel } from "../shell/menu-panel";
import { PRODUCT_PAGE_CSS } from "../shell/product-page.styles";
import { useChrome } from "../shell/use-chrome";
import { SELLA_SKIN_CSS } from "./skin.styles";
import { SELLA_CSS } from "./styles";

/** The shop front: a striped awning, the name, the basket and one wide
 *  search field, since people come here knowing what they want. */
export function SellaHeader(props: LookHeaderProps) {
  const chrome = useChrome(props);
  const base = useStoreBase();
  const { locale } = chrome;
  return (
    <>
      <LookStyle id="base" css={BASE_CSS} />
      <LookStyle id="menu" css={MENU_CSS} />
      <LookStyle id="product-page" css={PRODUCT_PAGE_CSS} />
      <LookStyle id="sella" css={SELLA_CSS + SELLA_SKIN_CSS} />
      <header className={cn("t4m-head", chrome.rtl && "[direction:rtl]")} data-t4-rtl={chrome.rtl || undefined}>
        <div className="t4m-valance" aria-hidden="true" />
        <div className="t4m-bar">
          <button
            ref={chrome.toggleRef}
            type="button"
            className="t4m-toggle"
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
            <form className="t4m-search" action={`${base}/search`} role="search">
              <MaterialIcon name="search" className="text-2xl" />
              <input type="search" name="q" data-own-focus autoComplete="off" enterKeyHint="search" placeholder={souqString("search", locale)} aria-label={souqString("search", locale)} />
            </form>
          )}
          {chrome.showCart && (
            <StoreLink href="/cart" className="t4m-cart" aria-label={chrome.cartLabel} data-bump={chrome.bump || undefined}>
              <MaterialIcon name="shopping_basket" className="text-2xl" />
              <span>{chrome.count}</span>
            </StoreLink>
          )}
        </div>
      </header>
      <MenuPanel chrome={chrome} className="t4m-menu" photos />
    </>
  );
}
