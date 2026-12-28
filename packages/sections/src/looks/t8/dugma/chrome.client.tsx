"use client";

// Dugma's header and footer: on the home page the bar lies on the tiles over
// the machine, and every page wears the machine's green enamel.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../say";
import { findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { aloneCss } from "../shelf";
import { skinOf } from "../skin";
import { COIL_CSS } from "./coil";
import { LED_CSS } from "./led";

/** A product alone in its row: its compartment is as wide as the machine, the
 *  white rail with the price lies under the photo and the name. */
const ALONE = aloneCss(
  (card) => `${card}{--rail:calc(var(--price,1.45rem) + 1.5rem)}
${card}>:first-child{grid-area:1/1;align-self:end;z-index:1;margin-bottom:var(--rail)}
${card}>:last-child{grid-area:1/1/2/-1;align-self:stretch;justify-content:flex-end}
${card}>:last-child>:first-child{order:1;flex-wrap:nowrap;height:var(--rail);border-start-end-radius:.9rem}
${card}>:last-child>:not(:first-child){margin-block:0 .9rem;margin-inline-start:calc(var(--photo) + var(--apart))}`,
);

const SKIN = `${skinOf("press_drop", ".9rem", 900)}${findingCss({ photo: "4/4.6", corner: ".9rem", weight: 900, box: "1rem" })}${COIL_CSS}${LED_CSS}${ALONE}
[data-store-root] [data-photo-ask]>div{padding-top:min(20vw,9svh)}
[data-store-root] [data-photo-ask] a{background:#effff7;color:#00452f}
@media (max-width:1023px){[data-photo-ask]:lang(en) img[src*=t8_dugma]{scale:-1 1}}
@media (min-width:1024px){[data-store-root] [data-photo-ask]>div{padding-top:0}}
`;

export function DugmaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="dugma" className={cn("z-40 w-full", h.isHome ? "absolute inset-x-0 top-0 text-[#f6fffb]" : "relative bg-bk-surface text-bk-ink")}>
      <style href="bk-t8_dugma" precedence="bk-sections">{SKIN}</style>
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

export function DugmaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-7xl font-black leading-[1.15] lg:text-9xl lg:leading-[1.15]"
      buttonClassName="bg-bk-on-secondary text-bk-secondary"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp", "لە واتسئاپ بپرسە")}
    />
  );
}
