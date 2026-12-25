"use client";

// Fuse's header and footer. On the home page the bar lies on the wall and
// goes dark and light with it (./night).

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../../t3/shared";
import { findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { skinOf } from "../skin";

/** The price tag's own terminal, at the end the price reads towards. */
const SKIN = `${skinOf("1.1rem", 900)}${findingCss({ photo: "4/4.7", corner: "1.4rem", weight: 900, box: "1.4rem" })}
[data-store-root]{--bk-on-primary:#ffc814!important}
.fuse-tag::after{content:"";position:absolute;inset-inline-start:100%;top:28%;height:44%;width:.36rem;border-start-end-radius:.3rem;border-end-end-radius:.3rem;background:var(--bk-primary)}
[data-store-root] [data-photo-ask]>div{padding-top:min(52vw,24svh)}
[data-store-root] [data-photo-ask]>div>div{display:flex;flex-direction:column;align-items:center;text-align:center}
[data-store-root] [data-photo-ask] p{margin-inline:auto}
@media (min-width:1024px){.fuse-tag::after{width:.5rem}[data-store-root] [data-photo-ask]>div{padding-top:0}[data-store-root] [data-photo-ask]>div>div{display:block;text-align:inherit}[data-store-root] [data-photo-ask] p{margin-left:0;margin-right:0}}
`;

export function FuseHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="fuse" className={cn("z-40 w-full text-bk-ink", h.isHome ? "absolute inset-x-0 top-0" : "relative bg-bk-surface")}>
      <style href="bk-t8_fuse" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[92rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-12", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-bold" />
        </div>
        <ShopName h={h} className="text-[1.75rem] font-black lg:text-[2.5rem]" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function FuseFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-[#ffc814]"
      nameClassName="text-7xl font-black leading-[1.15] lg:text-9xl lg:leading-[1.15]"
      buttonClassName="bg-[#ffc814] text-[#14100a]"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
