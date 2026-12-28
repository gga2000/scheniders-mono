"use client";

// Sammia's header and footer: quiet lines on the red wall.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../say";
import { findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { aloneCss } from "../shelf";
import { skinOf } from "../skin";

const SKIN = `${skinOf("sound_up", "999px", 900)}${findingCss({ photo: "1/1", corner: "1.15rem", weight: 900, box: "1.4rem" })}
[data-store-root] li>.opacity-80{opacity:.92}
.sammia-holes{background:radial-gradient(circle,#6f0301 0 .13rem,transparent .16rem) 0 50%/.525rem .525rem}
${aloneCss((card) => `${card}{--gap:1.625rem}${card}>:nth-child(2){align-self:stretch;margin-top:0}${card} .sammia-holes{align-self:stretch;height:auto}`)}
@media (max-width:1023px){[data-photo-ask] img[src*=t8_sammia]{scale:1.35;transform-origin:100% 80%}
[data-photo-ask]:lang(en) img[src*=t8_sammia]{transform-origin:0 80%}
[data-photo-ask]:has(img[src*=t8_sammia])>div>div{max-width:15rem}
[data-photo-ask]:lang(en):has(img[src*=t8_sammia])>div>div{align-self:flex-start;max-width:16rem}}
@media (min-width:1024px){.sammia-holes{background-size:.65rem .65rem;background-image:radial-gradient(circle,#6f0301 0 .165rem,transparent .2rem)}}
`;

export function SammiaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="sammia" className={cn("z-40 w-full", h.isHome ? "absolute inset-x-0 top-0 text-[#fff4ef]" : "relative bg-bk-surface text-bk-ink")}>
      <style href="bk-t8_sammia" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[92rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-12", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-bold" />
        </div>
        <ShopName h={h} className="text-[1.75rem] font-black lg:text-[2.5rem]" cut="t8-name text-center" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function SammiaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-7xl font-black leading-[1.2] lg:text-9xl lg:leading-[1.2]"
      buttonClassName="bg-bk-on-secondary text-bk-secondary"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp", "لە واتسئاپ بپرسە")}
    />
  );
}
