"use client";

// Lakta's header and footer. Every shelf stands on the green wall the photos
// hang on; the page ends in the side of a tied bale.

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { ScenePhoto } from "../../t3/shared";
import { SHELVES, findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { lineInTheSun } from "../../t6/skin";
import { KurdishLetters } from "../kurdish";
import { wearSkin } from "../skin";
import { tell } from "../tell";
import { PHOTOS } from "./tag";

const WALL = `[data-store-root] :is([data-section-type=product_grid],${SHELVES},[data-product-scene=bale])`;
const PAPER_LINE = (side: "right" | "left") =>
  `border-image:url(${PHOTOS}/tag-${side}.webp) 0 ${side === "right" ? "145 0 43" : "43 0 145"} fill/0 ${side === "right" ? "var(--string) 0 var(--edge)" : "var(--edge) 0 var(--string)"} stretch;padding-${side}:calc(var(--string) + 4px);padding-${side === "right" ? "left" : "right"}:18px`;
const SKIN = `${wearSkin(400)}${lineInTheSun("rgb(0 60 24 / .6)")}${findingCss({ photo: "3/4", corner: ".75rem", weight: 400, box: "1rem" })}
[data-store-root]{font-synthesis:none}
.on-the-heap{text-shadow:0 1px 3px rgb(0 44 18/.55),0 0 14px rgb(0 44 18/.8)}.on-the-heap .material-symbols-rounded,.on-the-heap svg{filter:drop-shadow(0 1px 4px rgb(0 44 18/.75))}
${WALL}{--bk-surface:#0d6a33;--bk-surface-alt:#187f40;--bk-ink:#f3fff0;--bk-ink-soft:#dcf3d9;--bk-ink-faint:#c3e4c1;--bk-divider:rgb(243 255 240 / .28);--bk-danger:#ffd3c6;--bk-success:#c9f7c0;color:#f3fff0}
${WALL}>section{background:var(--bk-surface)}
[data-store-root] [data-lazy]:has(>:is([data-section-type=product_grid],[data-section-type=price_baskets],[data-section-type=photo_ask],${SHELVES})){background:#0d6a33}
[data-store-root] [data-photo-ask] h2{font-size:clamp(3.6rem,18vw,5rem);line-height:1.15}
[data-store-root] [data-photo-ask]::before{content:"";position:absolute;inset-inline:0;top:0;height:1.75rem;background:url(${PHOTOS}/strap.webp) 0 0/auto 100%;box-shadow:0 .25rem .7rem rgb(0 40 16/.5)}
@media (min-width:1024px){[data-store-root] [data-photo-ask] h2{font-size:8rem}[data-store-root] [data-photo-ask]::before{height:2.75rem}}
.price-tag{filter:drop-shadow(0 2px 2px rgb(0 40 16/.35)) drop-shadow(0 6px 8px rgb(0 40 16/.28));rotate:-3deg}
@keyframes tag-pass{from{rotate:-15deg}45%{rotate:5deg}75%{rotate:-6deg}to{rotate:-3deg}}
@keyframes tag-swing{0%{rotate:-3deg}22%{rotate:10deg}45%{rotate:-11deg}68%{rotate:3deg}85%{rotate:-6deg}100%{rotate:-3deg}}
@media (hover:hover) and (prefers-reduced-motion:no-preference){.group:hover .price-tag{animation:tag-swing 1.5s ease-in-out}}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference) and (hover:none){.price-tag{animation:tag-pass linear both;animation-timeline:view();animation-range:entry 0% cover 62%}}}
[data-product-scene=bale] [data-scene-price]{--string:54px;--edge:16px;width:fit-content;max-width:100%;min-height:80px;align-items:center;color:#17351f;rotate:-2deg;filter:drop-shadow(0 2px 2px rgb(0 40 16/.35)) drop-shadow(0 6px 8px rgb(0 40 16/.28));${PAPER_LINE("left")}}
[data-product-scene=bale] [class*="text-right"]>[data-scene-price]{margin-left:auto;${PAPER_LINE("right")}}
@media (min-width:1024px){[data-product-scene=bale] [data-scene-price]{--string:75px;--edge:22px;min-height:111px}}
`;

export function LaktaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="lakta" className={cn("z-40 w-full text-[#f3fff0]", h.overHero ? "absolute inset-x-0 top-0" : "relative bg-[#0a5228]")}>
      <style href="bk-t7_lakta" precedence="bk-sections">{SKIN}</style>
      <KurdishLetters locale={h.locale} heavy />
      <div className={cn("relative z-20 mx-auto flex h-[4.25rem] max-w-[100rem] items-center gap-2 px-4 lg:h-28 lg:gap-10 lg:px-16", h.overHero && !h.open && "on-the-heap", h.rtl && "[direction:rtl]")}>
        <ShopName h={h} className={cn("text-start text-[2.1rem] lg:text-[3.2rem]", h.locale === "ku" ? "font-bold" : "font-normal")} />
        <NavRow h={h} className="[direction:ltr] lg:flex-1" linkClassName="text-base font-semibold" />
        <div className="ms-auto flex items-center">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName="bg-bk-primary text-bk-on-primary" />}
          <MenuButton h={h} className="lg:hidden" />
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function LaktaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="relative isolate bg-[#073a1b] pt-40 text-[#f3fff0] lg:pt-80"
      nameClassName="text-7xl font-normal leading-[1.2] lg:text-9xl lg:leading-[1.2]"
      buttonClassName="bg-bk-primary text-bk-on-primary"
      ask={tell(p.ctx.runtime.locale, "راسلنا واتساب", "Message us on WhatsApp", "لە واتسئاپ بنووسە")}
    >
      <div className="absolute inset-x-0 top-0 -z-10 h-56 overflow-hidden [mask-image:linear-gradient(#000_45%,transparent)] lg:h-96">
        <ScenePhoto src={`${PHOTOS}/bale.webp`} wide={`${PHOTOS}/bale-wide.webp`} />
      </div>
    </LookFooterFrame>
  );
}
