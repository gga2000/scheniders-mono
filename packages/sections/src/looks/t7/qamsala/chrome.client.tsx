"use client";

// Qamsala's header and footer. The shop's name is woven on a white label:
// on the home page it is sewn at the neck of the jacket, where a jacket's
// label is. The footer is the lining again.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { ScenePhoto } from "../../t3/shared";
import { findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { lineInTheSun } from "../../t6/skin";
import { KurdishLetters } from "../kurdish";
import { MySize } from "../my-size";
import { wearSkin } from "../skin";
import { tell } from "../tell";
import { PHOTOS } from "./zip";

const SKIN = `${wearSkin(900)}${lineInTheSun("rgb(0 20 120 / .6)")}${findingCss({ photo: "3/4", corner: "1rem", weight: 900, box: "1.25rem" })}
.snap{background:rgb(11 13 18/.62);border-radius:999px}
.woven{filter:drop-shadow(0 2px 3px rgb(0 8 50/.45));border-style:solid;border-width:0;border-image:url(${PHOTOS}/label.webp) 0 64 fill/0 .85rem/0 stretch;color:#0b0d12}
`;

export function QamsalaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="qamsala" className={cn("z-40 w-full text-[#f7f9ff]", h.overHero ? "absolute inset-x-0 top-0" : "relative bg-bk-surface")}>
      <style href="bk-t7_qamsala" precedence="bk-sections">{SKIN}</style>
      <KurdishLetters locale={h.locale} />
      <MySize tenantId={p.ctx.tenant.id} />
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[100rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className={cn("lg:hidden", h.overHero && "snap")} />
          <NavRow h={h} className={cn("[direction:ltr] lg:-mx-3", h.overHero && "snap")} linkClassName="text-base font-semibold" />
        </div>
        <ShopName h={h} className="woven px-6 text-[1.35rem] font-black lg:px-9 lg:text-[1.875rem] lg:leading-normal" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className={cn("hidden sm:flex", h.overHero && "snap mr-2")} />}
          {p.props.show_cart && <CartButton locale={h.locale} className={h.overHero ? "snap" : undefined} badgeClassName={h.overHero ? "bg-[#f7f9ff] text-[#0a2fd6]" : undefined} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function QamsalaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="relative isolate overflow-hidden bg-[#0a2fd6] text-[#f7f9ff]"
      nameClassName="text-6xl font-black leading-[1.25] lg:text-8xl lg:leading-[1.25]"
      buttonClassName="bg-[#f7f9ff] text-[#0a2fd6]"
      ask={tell(p.ctx.runtime.locale, "راسلنا واتساب", "Message us on WhatsApp", "لە واتسئاپ بنووسە")}
    >
      <div className="absolute inset-0 -z-10 opacity-45 mix-blend-multiply">
        <ScenePhoto src={`${PHOTOS}/lining.webp`} wide={`${PHOTOS}/lining-wide.webp`} />
      </div>
    </LookFooterFrame>
  );
}
