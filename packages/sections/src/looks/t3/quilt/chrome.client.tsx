"use client";

// Quilt's header and footer: a cream bar with the shop's name in the
// middle, and a navy hem at the end of the page.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, Wordmark, useLookHeader } from "../chrome.client";
import { say } from "../shared";
import { baseSkin } from "../skin";

const SKIN = baseSkin("0.75rem");

export function QuiltHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header className="relative z-40 w-full bg-bk-surface text-bk-ink">
      <style href="bk-t3_quilt" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[86rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-[5.5rem] lg:px-14", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-[0.95rem] font-medium" />
        </div>
        <Wordmark h={h} className="text-center max-w-[52vw] text-[1.6rem] font-bold leading-normal [direction:ltr] lg:text-[2.1rem]" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function QuiltFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-4xl font-bold leading-normal lg:text-5xl lg:leading-normal"
      buttonClassName="bg-bk-accent text-bk-on-accent"
      ask={say(p.ctx.runtime.locale, "احچي ويانا واتساب", "Talk to us on WhatsApp")}
    />
  );
}
