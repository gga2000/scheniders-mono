"use client";

// Blocks' header and footer. At home the bar carries the hero's sky, so
// the two are one picture; elsewhere it is white.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, Wordmark, useLookHeader } from "../chrome.client";
import { say } from "../shared";
import { baseSkin } from "../skin";

const SKIN = `${baseSkin("999px")}
[data-store-root] :is(input:not([type=tel]),select,textarea){border-radius:1rem!important}
`;

export function BlocksHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header className={cn("relative z-40 w-full text-bk-ink", h.isHome ? "bg-[#cdebfc]" : "bg-bk-surface")}>
      <style href="bk-t3_blocks" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto flex h-16 max-w-[80rem] items-center gap-2 px-5 lg:h-24 lg:px-14", h.rtl && "[direction:rtl]")}>
        <Wordmark h={h} className="text-[1.6rem] font-extrabold leading-none [direction:ltr] lg:text-[2.1rem]" />
        <NavRow h={h} className="mx-auto [direction:ltr]" linkClassName="font-semibold" />
        <div className="-me-2.5 ms-auto flex items-center lg:me-0 lg:ms-0">
          {p.props.show_search && <SearchButton locale={h.locale} />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
          <MenuButton h={h} className="lg:hidden" />
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function BlocksFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-5xl font-extrabold tracking-[-0.02em] lg:text-7xl"
      buttonClassName="bg-[#ffcf24] text-[#14204a]"
      ask={say(p.ctx.runtime.locale, "احچي ويانا واتساب", "Talk to us on WhatsApp")}
    />
  );
}
