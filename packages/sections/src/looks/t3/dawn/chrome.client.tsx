"use client";

// Dawn's header and footer. On the home page the bar lies on the photo with
// no ground of its own; anywhere else it is a plain bar. The skin here also
// turns the whole store to evening while the routine shows the night.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, Wordmark, useLookHeader } from "../chrome.client";
import { baseSkin } from "../skin";
import { say } from "../shared";

const SKIN = `${baseSkin("999px")}
[data-store-root]{transition:background-color 900ms ease}
[data-store-root] :is(section,header,footer){transition:background-color 900ms ease,color 700ms ease}
[data-store-root][data-dawn-dusk]{--bk-surface:#171a45!important;--bk-surface-alt:#23275c!important;--bk-ink:#fdf0e6!important;--bk-ink-soft:rgb(253 240 230 / .74)!important;--bk-ink-faint:rgb(253 240 230 / .5)!important;--bk-divider:rgb(253 240 230 / .16)!important;--bk-primary:#fdf0e6!important;--bk-on-primary:#171a45!important;--bk-danger:#ffb09c!important;--bk-accent:#2f3575!important;--bk-on-accent:#fdf0e6!important}
@media (prefers-reduced-motion:reduce){[data-store-root],[data-store-root] :is(section,header,footer){transition:none}}
`;

export function DawnHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="dawn" className={cn("z-40 w-full text-bk-ink", h.overHero ? "absolute inset-x-0 top-0" : "relative bg-bk-surface")}>
      <style href="bk-t3_dawn" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[86rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-14", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-[0.95rem] font-medium" />
        </div>
        <Wordmark h={h} className="text-center max-w-[52vw] text-xl font-semibold [direction:ltr] lg:text-2xl" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function DawnFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-4xl font-semibold lg:text-5xl"
      buttonClassName="bg-[#fdf0e6] text-[#2b1a14]"
      ask={say(p.ctx.runtime.locale, "اسألينا واتساب", "Ask us on WhatsApp")}
    />
  );
}
