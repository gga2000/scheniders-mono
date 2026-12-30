"use client";

// Sangeen's header and footer. On the home page the bar lies on the photo
// of the tea and takes its light or dark side (see ./skin).

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../../t3/shared";
import { ShopName } from "../shop-name";
import { findingCss } from "../finding";
import { lineInTheSun, skinOf } from "../skin";

const SKIN = `${skinOf("999px", 900)}${lineInTheSun("rgb(110 30 2 / .55)")}${findingCss({ photo: "4/5", corner: "1.5rem", weight: 900 })}`;

export function SangeenHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header
      data-look-header="sangeen"
      className={cn("z-40 w-full", h.overHero ? "absolute inset-x-0 top-0 text-[#fff0d9] [[data-store-root]:has([data-tea-photo=light])_&]:text-[#3a1404]" : "relative bg-bk-surface text-bk-ink")}
    >
      <style href="bk-t6_sangeen" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[90rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-semibold" />
        </div>
        <ShopName h={h} className="text-2xl font-black lg:text-4xl" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName={h.overHero ? "bg-[#fff0d9] text-[#2f0f05]" : "bg-[#a83a08] text-[#fff1da]"} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function SangeenFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-6xl font-black leading-[1.3] lg:text-8xl lg:leading-[1.3]"
      buttonClassName="bg-[#ffb45c] text-[#3a0b02]"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
