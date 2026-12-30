"use client";

// Sandana's header and footer. On the home page the bar is written on the
// pink wall itself; elsewhere it stands on the page's pale pink.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../../t3/shared";
import { ShopName } from "../shop-name";
import { SHELVES, findingCss } from "../finding";
import { lineInTheSun, moreOnTheGround, skinOf } from "../skin";
import { PHOTOS } from "./wall";

// The shelves of products run along the wall from edge to edge, wherever
// they are: the section takes the wall's colour and its ink.
const WALL = `[data-store-root] :is([data-section-type=product_grid],${SHELVES})`;
const SKIN = `${skinOf("999px", 700)}${moreOnTheGround}${lineInTheSun("rgb(122 6 56 / .55)")}${findingCss({ photo: "4/5", corner: "0", weight: 700, box: "0.5rem", toEdge: true })}
${WALL}{--bk-surface:#ee5a8b;--bk-surface-alt:#f27ba3;--bk-ink:#43081f;--bk-ink-soft:#43081f;--bk-ink-faint:#4d0b26;--bk-divider:rgb(67 8 31 / .28);--bk-primary:#43081f;--bk-on-primary:#fff4ea;--bk-danger:#6d0010;color:#43081f}
${WALL}>section{background:#fd5a8c url(${PHOTOS}/plaster.webp) 0 0/380px;background-blend-mode:multiply}
[data-store-root] [data-section-type=product_grid]>section{padding-inline:0;padding-bottom:0}
[data-store-root] [data-section-type=product_grid] :is([data-catalog-tools],[data-category-links]){margin-inline:0;padding-inline:1.25rem}
[data-store-root] [data-section-type=product_grid] :is([data-catalog-tools] button[aria-pressed=true],[data-load-more]>span:last-child,[data-search-wish] button[type=submit]){color:#fff4ea!important}
@media (min-width:1024px){[data-store-root] [data-section-type=product_grid] :is([data-catalog-tools],[data-category-links]){padding-inline:4rem}}
`;

export function SandanaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="sandana" className={cn("z-40 w-full", h.overHero ? "absolute inset-x-0 top-0 bg-[linear-gradient(rgb(122_6_56/.22),transparent)] text-[#fff4ea]" : "relative bg-bk-surface text-bk-ink")}>
      <style href="bk-t6_sandana" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[100rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className={cn("[direction:ltr] lg:-mx-3", h.overHero && "[text-shadow:0_0_.7em_rgb(122_6_56/.6),0_0_.2em_rgb(122_6_56/.65)]")} linkClassName="text-base font-semibold" />
        </div>
        <ShopName h={h} className="text-[1.7rem] font-bold lg:text-4xl" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName={h.overHero && !h.open ? "bg-[#fff4ea] text-[#43081f]" : undefined} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function SandanaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-6xl font-bold leading-[1.3] lg:text-8xl lg:leading-[1.3]"
      buttonClassName="bg-[#fff4ea] text-[#43081f]"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
