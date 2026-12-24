"use client";

import type { LookHeaderProps } from "../../types";
import { chromeString } from "../../../helpers/chrome-strings";
import { MaterialIcon } from "../../../helpers/primitives";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { BASE_CSS } from "../shell/base.styles";
import { Logo } from "../shell/logo";
import { LookStyle } from "../shell/look-style";
import { MENU_CSS } from "../shell/menu.styles";
import { MenuPanel } from "../shell/menu-panel";
import { PRODUCT_PAGE_CSS } from "../shell/product-page.styles";
import { useChrome } from "../shell/use-chrome";
import { DAFTAR_SKIN_CSS } from "./skin.styles";
import { DAFTAR_CSS } from "./styles";

/** The top edge of a notebook: the name, and the categories as coloured
 *  dividers sticking out of the pages. */
export function DaftarHeader(props: LookHeaderProps) {
  const chrome = useChrome(props);
  return (
    <>
      <LookStyle id="base" css={BASE_CSS} />
      <LookStyle id="menu" css={MENU_CSS} />
      <LookStyle id="product-page" css={PRODUCT_PAGE_CSS} />
      <LookStyle id="daftar" css={DAFTAR_CSS + DAFTAR_SKIN_CSS} />
      <header className={cn("t4n-head", chrome.rtl && "[direction:rtl]")} data-t4-rtl={chrome.rtl || undefined}>
        <div className="t4n-bar">
          <StoreLink href="/" className="t4n-mark">
            <Logo src={chrome.logo} name={chrome.name} />
          </StoreLink>
          <nav className="t4n-links">
            {chrome.links.map((l) => (
              <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
          {chrome.showCart && (
            <StoreLink href="/cart" className="t4n-cart" aria-label={chrome.cartLabel} data-bump={chrome.bump || undefined}>
              <MaterialIcon name="shopping_bag" className="text-3xl" />
              {chrome.count > 0 && <b>{chrome.count}</b>}
            </StoreLink>
          )}
          <button
            ref={chrome.toggleRef}
            type="button"
            className="t4n-toggle"
            onClick={chrome.toggle}
            aria-label={chromeString("menu", chrome.locale)}
            aria-expanded={chrome.open}
            aria-controls={chrome.sheetId}
          >
            <MaterialIcon name="menu" className="text-3xl" />
          </button>
        </div>
        {chrome.categories.length > 0 && (
          <ul className="t4n-tabs">
            {chrome.categories.map((c) => (
              <li key={c.id}>
                <StoreLink href={c.href}>{c.label}</StoreLink>
              </li>
            ))}
          </ul>
        )}
      </header>
      <MenuPanel chrome={chrome} className="t4n-menu" photos />
    </>
  );
}
