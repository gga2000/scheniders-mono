"use client";

// Kashta's header and footer. On the home page the bar stays in the sky
// while the night goes by, in the ink of the hour, and leaves with it;
// everywhere else it is a plain line on the sand.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../../t3/shared";
import { ShopName } from "../shop-name";
import { skinOf } from "../skin";
import { CREAM, DUSK } from "./desert";

// The bar's own box is empty on the home page, so it is the box around it
// that holds on to the window. The shelf slides up over the camp like a
// sheet, in the morning's light.
const CAMP = "[data-store-root]:has([data-camp-hours])";
const SHELF = "[data-store-root] :has(>[data-section-type=camp_hours])+div>[data-section-type=product_grid]";
const SKIN = `${skinOf("1.1rem", 900)}
[data-store-root]{--bk-on-primary:${CREAM}!important}
${CAMP} [data-section-type=site_header]{position:sticky!important;top:0;z-index:40}
${SHELF}{z-index:1;margin-top:-2rem;overflow:hidden;border-radius:2rem 2rem 0 0;background:var(--bk-surface)}
.kashta-bar{color:${CREAM};transition:color 500ms;transform:translateY(var(--camp-gone,0px))}
[data-store-root]:has([data-camp-hours][data-hour=morning]) .kashta-bar{color:${DUSK}}
@media (min-width:1024px){${SHELF}{margin-top:-3rem;border-radius:3rem 3rem 0 0}}
`;

export function KashtaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="kashta" className={cn("w-full", h.isHome ? "h-0" : "relative z-40")}>
      <style href="bk-t6_kashta" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24", h.isHome ? "kashta-bar lg:px-[4.5vw]" : "max-w-[100rem] lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-bold" />
        </div>
        <ShopName h={h} className="text-[1.9rem] font-black lg:text-[2.6rem]" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName="bg-[#ff9a3d] text-[#2a1533]" />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function KashtaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-[#0a0f33] text-[#fff1df]"
      nameClassName="text-7xl font-black lg:text-9xl"
      buttonClassName="bg-[#ff9a3d] text-[#2a1533]"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
