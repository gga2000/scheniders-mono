"use client";

// Mist's header and footer: a plain bar with the shop's name, which lies
// on the sun wherever a page opens with one of the look's scenes.

import type { CSSProperties } from "react";
import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, Wordmark, useLookHeader } from "../chrome.client";
import { say } from "../shared";
import { emWidth, shorten, sizeFor } from "./letters";
import { MIST_SKIN } from "./skin";

// Over a sunny scene the bar has no ground of its own: cream words on the
// wall, and round buttons. The bottle's label already says the shop's name,
// so there it is left out, until the menu covers the bottle. The home page's
// and the product page's sun comes from the left in every language, so links
// that start there are dark. A browser that cannot ask what the page holds
// keeps the plain bar, and so does a home page that opens with another part.
const OVER = "[data-store-root]:has([data-perfume-bottle],[data-product-stage=sunlit],[data-sun-top]) [data-mist-bar]:not([data-own-line])";
const SKIN = `${MIST_SKIN}
[data-mist-bar]{position:relative;background:var(--bk-surface);color:var(--bk-ink)}
${OVER}{position:absolute;inset:0 0 auto;background:none;color:#fff3dc}
${OVER} .mist-round{background:#fff3dc;color:#2b1505;border-radius:999px;box-shadow:0 .25rem .8rem rgb(58 26 2/.22)}
[data-store-root]:has([data-perfume-bottle]) [data-mist-bar]:not([data-own-line]) .mist-name{visibility:hidden}
[data-store-root]:has([data-perfume-bottle],[data-product-stage=sunlit]) [data-mist-bar=ltr]:not([data-own-line]) nav{color:#2b1505}
`;

/** The shop's name whole in the bar: on one line, or on two when that would
 *  set it small. */
function barFit(name: string) {
  const size = (oneLine: number, box: string, one: number, two: number) => (emWidth(name) <= oneLine ? sizeFor(name, 1, box, 1.1, one) : sizeFor(name, 2, box, 1, two));
  return { "--bar": size(10, "56vw", 1.75, 1.35), "--bar-lg": size(16, "34vw", 2.25, 1.6) } as CSSProperties;
}

export function MistHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  const name = shorten(h.wordmark, 2, 11);
  return (
    <header data-mist-bar={h.rtl ? "rtl" : "ltr"} data-own-line={h.isHome && !h.overHero ? "" : undefined} className="z-40 w-full">
      <style href="bk-t3_mist" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[100rem] grid-cols-[1fr_auto_1fr] items-center px-3.5 lg:h-24 lg:px-10", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="mist-round lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="font-bk-display text-xl font-extrabold" />
        </div>
        <Wordmark
          h={{ ...h, wordmark: name }}
          style={barFit(name)}
          className={cn("mist-name max-w-[56vw] text-[length:var(--bar)] font-black leading-none [direction:ltr] lg:max-w-[34vw] lg:text-[length:var(--bar-lg)]", h.open && "!visible")}
          nameClassName="text-balance text-center"
        />
        <div className="flex items-center justify-end gap-2">
          {p.props.show_search && <SearchButton locale={h.locale} className="mist-round hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} className="mist-round" badgeClassName="-right-1 -top-1 !bg-[#b3260f] !text-[#fff3dc]" />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function MistFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-[3.4rem] font-black leading-none lg:text-[5.5rem]"
      buttonClassName="bg-[#fff3dc] text-[#2b1505]"
      ask={say(p.ctx.runtime.locale, "احچي ويانا واتساب", "Talk to us on WhatsApp")}
    />
  );
}
