"use client";

import { useEffect, useState } from "react";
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
import { DAR_CSS } from "./styles";
import { DAR_SKIN_CSS } from "./skin.styles";
import { useWall } from "./wall-store";

/** The name written on the wall, two lines for a menu, and the cart in words. */
export function DarHeader(props: LookHeaderProps) {
  const chrome = useChrome(props);
  const { locale } = chrome;
  const wall = useWall((s) => s.wall);
  // The header sits over the page only where the rooms are; a home page
  // without them gives it its own ground once that is known.
  const [rooms, setRooms] = useState(chrome.isHome);
  useEffect(() => {
    setRooms(chrome.isHome && document.querySelector("[data-t4-rooms]") !== null);
  }, [chrome.isHome]);

  return (
    <>
      <LookStyle id="base" css={BASE_CSS} />
      <LookStyle id="menu" css={MENU_CSS} />
      <LookStyle id="product-page" css={PRODUCT_PAGE_CSS} />
      <LookStyle id="finding" css={FINDING_CSS} />
      <LookStyle id="ready-parts" css={READY_PARTS_CSS + KEPT_PAGE_CSS} />
      <LookStyle id="dar" css={DAR_CSS + DAR_SKIN_CSS} />
      <header
        className={cn("t4d-head", chrome.rtl && "[direction:rtl]")}
        data-t4-rtl={chrome.rtl || undefined}
        data-over={rooms || undefined}
        data-wall={rooms && !chrome.open ? (wall ?? undefined) : undefined}
      >
        <div className="t4d-bar">
          <StoreLink href="/" className="t4d-mark">
            <Logo src={chrome.logo} name={chrome.name} />
          </StoreLink>
          <nav className="t4d-links">
            {chrome.links.map((l) => (
              <StoreLink key={`${l.href}-${l.label}`} href={l.href}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
          <div className="t4d-tools">
            {chrome.showCart && (
              <StoreLink href="/cart" className="t4d-cart" aria-label={chrome.cartLabel} data-bump={chrome.bump || undefined}>
                <span>{t4String("basket", locale)}</span>
                <b>{chrome.count}</b>
              </StoreLink>
            )}
            <button
              ref={chrome.toggleRef}
              type="button"
              className="t4d-toggle"
              onClick={chrome.toggle}
              aria-label={chromeString("menu", locale)}
              aria-expanded={chrome.open}
              aria-controls={chrome.sheetId}
            >
              <i />
              <i />
            </button>
          </div>
        </div>
      </header>
      <MenuPanel chrome={chrome} className="t4d-menu" />
    </>
  );
}
