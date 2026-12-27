"use client";

// Ghurza's header and footer. On the home page the bar lies on the
// turquoise table, above the hoop; elsewhere on linen.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../../t3/shared";
import { ShopName } from "../shop-name";
import { findingCss } from "../finding";
import { skinOf } from "../skin";

// The tile that opens the rest of the list is round, like the hoops, whose
// clasps stand above their pictures and keep clear of the filters.
const SKIN = `${skinOf("999px", 800)}${findingCss({ photo: "1", corner: "50%", weight: 800, centred: true })}
[data-store-root] [data-load-more]{align-self:start;height:auto;min-height:0!important;aspect-ratio:1;border-radius:50%!important}
[data-store-root] [data-catalog-rail]{margin-bottom:1.5rem}
`;

export function GhurzaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="ghurza" className={cn("z-40 w-full", h.overHero ? "absolute inset-x-0 top-0 text-[#06303b]" : "relative bg-bk-surface text-bk-ink")}>
      <style href="bk-t6_ghurza" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[90rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-semibold" />
        </div>
        <ShopName h={h} className="text-2xl font-extrabold lg:text-4xl" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName="bg-[#c8321d] text-[#fffdf7]" />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function GhurzaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-6xl font-extrabold leading-[1.3] lg:text-8xl lg:leading-[1.3]"
      buttonClassName="bg-[#02c5ba] text-[#06303b]"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
