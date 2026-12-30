"use client";

// Hawa's header and footer. On the home page the bar is on the lime wall
// itself, in black; everywhere else it is the asphalt, in lime.

import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../../t3/shared";
import { ShopName } from "../shop-name";
import { SHELVES, findingCss } from "../finding";
import { moreOnTheGround, skinOf } from "../skin";
import { ASPHALT, GLOW, TAR } from "./street";

// Black buttons say their word in lime; the shelves of products lie on the
// road from edge to edge.
const ROAD = `[data-store-root] :is([data-section-type=product_grid],${SHELVES})`;
const SKIN = `${skinOf("999px", 900)}${moreOnTheGround}${findingCss({ photo: "4/3", corner: "0", tile: ["10.5rem", "14rem"], weight: 900, box: "0", toEdge: true })}
[data-store-root]{--bk-on-primary:${GLOW}!important}
[data-store-root]:has([data-hold-ride]){background-color:${TAR}!important}
${ROAD}{--bk-surface:${TAR};--bk-surface-alt:#23281a;--bk-ink:#f4f7dc;--bk-ink-soft:#d5dab4;--bk-ink-faint:#aab088;--bk-divider:rgb(244 247 220 / .24);--bk-primary:${GLOW};--bk-on-primary:${TAR};--bk-danger:#ffb09c;color:#f4f7dc}
${ROAD}>section{background:${ASPHALT}}
[data-store-root] [data-section-type=product_grid]>section{padding-inline:0;padding-bottom:0}
[data-store-root] ${SHELVES} :is(h2,.tabular-nums>bdi){color:${GLOW}}
[data-store-root] :is(${SHELVES} h2,[data-remaining]){transform:skewX(-9deg)}
[data-store-root] [data-load-more]>[data-remaining]{color:${GLOW}!important}
[data-store-root] [data-load-more]>span:last-child{background-color:${GLOW}!important}
@media (max-width:1023px){[data-store-root] ${SHELVES} h2{font-size:clamp(1.5rem,6.9vw,2rem)}}
[data-store-root] [data-section-type=product_grid] :is([data-catalog-tools],[data-category-links]){margin-inline:0;padding-inline:1.25rem}
@media (min-width:1024px){[data-store-root] [data-section-type=product_grid] :is([data-catalog-tools],[data-category-links]){padding-inline:4rem}}
`;

export function HawaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="hawa" className={cn("z-40 w-full", h.overHero ? "absolute inset-x-0 top-0 text-[#11140a]" : "relative text-[#dbe93a]")} style={h.overHero ? undefined : { background: ASPHALT }}>
      <style href="bk-t6_hawa" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[100rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-bold" />
        </div>
        <ShopName h={h} className="text-[1.7rem] font-black [transform:skewX(-9deg)] lg:text-4xl" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName={h.overHero ? "bg-[#11140a] text-[#dbe93a]" : "bg-[#dbe93a] text-[#11140a]"} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function HawaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-[#11140a] text-[#f4f7dc]"
      nameClassName={cn("pb-1 text-6xl font-black leading-[1.45] text-[#dbe93a] [transform:skewX(-9deg)] lg:pb-4 lg:text-8xl lg:leading-[1.45]", readsRtl(p.ctx.runtime.locale) ? "origin-top-right" : "origin-bottom-left")}
      buttonClassName="bg-[#dbe93a] text-[#11140a]"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
