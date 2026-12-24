"use client";

// Gallery's header and footer: a name over the door, and nothing else that
// would take the eye off the halls.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, Wordmark, useLookHeader } from "../chrome.client";
import { say } from "../shared";
import { baseSkin } from "../skin";

const SKIN = `${baseSkin("0px")}
[data-store-root] :is(input,select,textarea){border-radius:0!important}
`;

export function GalleryHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header className={cn("z-40 w-full text-bk-ink", h.isHome ? "absolute inset-x-0 top-0" : "relative bg-bk-surface")}>
      <style href="bk-t3_gallery" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-10", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-[0.95rem] font-normal" />
        </div>
        <Wordmark h={h} logoClassName="rounded-none" className="max-w-[52vw] text-[1.7rem] font-semibold [direction:ltr] lg:text-[2.1rem]" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName="rounded-none" />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function GalleryFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-ink"
      nameClassName="text-5xl font-semibold lg:text-6xl"
      buttonClassName="bg-bk-primary text-bk-on-primary"
      ask={say(p.ctx.runtime.locale, "احچي ويانا واتساب", "Talk to us on WhatsApp")}
    />
  );
}
