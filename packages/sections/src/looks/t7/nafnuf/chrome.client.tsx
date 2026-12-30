"use client";

// Nafnuf's header and footer. On the home page the bar is written on the
// red room's own wall; elsewhere it stands on the page's cream. The footer
// comes in under a hem.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { lineInTheSun } from "../../t6/skin";
import { KurdishLetters } from "../kurdish";
import { wearSkin } from "../skin";
import { tell } from "../tell";
import { HEM_UP, hemMask } from "./hem";

const SKIN = `${wearSkin(800)}${lineInTheSun("rgb(90 0 4 / .55)")}${findingCss({ photo: "3/4", corner: "0", weight: 800, box: "1.5rem" })}
@property --hem{syntax:"<length>";inherits:true;initial-value:0px}
.hem-photo{${hemMask("3.75rem", "1.1rem")}}
@keyframes hem-sway{0%{--hem:0px}30%{--hem:14px}62%{--hem:-9px}84%{--hem:4px}100%{--hem:0px}}
@media (hover:hover) and (prefers-reduced-motion:no-preference){.group:hover .hem-photo{animation:hem-sway 1.5s ease-out}}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference) and (hover:none){.hem-photo{animation:hem-sway linear both;animation-timeline:view();animation-range:entry 0% cover 60%}}}
[data-product-scene=dress] [data-scene-sheet]::before{content:"";position:absolute;inset-inline:0;bottom:calc(100% - 1px);height:1.35rem;background:var(--bk-surface);-webkit-mask:${HEM_UP} 0 0/4.5rem 100% repeat-x;mask:${HEM_UP} 0 0/4.5rem 100% repeat-x}
[data-product-scene=dress] [data-scene-sheet]{margin-top:0}
@media (min-width:1024px){[data-product-scene=dress] [data-scene-sheet]::before{display:none}}
`;

export function NafnufHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="nafnuf" className={cn("z-40 w-full", h.overHero ? "absolute inset-x-0 top-0 text-[#fff0e2]" : "relative bg-bk-surface text-bk-ink")}>
      <style href="bk-t7_nafnuf" precedence="bk-sections">{SKIN}</style>
      <KurdishLetters locale={h.locale} />
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[100rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-semibold" />
        </div>
        <ShopName h={h} className={cn("text-[1.7rem] font-extrabold leading-normal lg:text-[2.25rem]", !h.overHero && "text-bk-primary")} />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName={h.overHero ? "bg-[#fff0e2] text-[#8c0b10]" : undefined} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function NafnufFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-6xl font-extrabold leading-[1.35] lg:text-8xl lg:leading-[1.35]"
      buttonClassName="bg-[#fff0e2] text-[#8c0b10]"
      ask={tell(p.ctx.runtime.locale, "اسألينا واتساب", "Ask us on WhatsApp", "لە واتسئاپ بنووسە")}
    />
  );
}
