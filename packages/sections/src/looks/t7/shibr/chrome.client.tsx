"use client";

// Shibr's header and footer. The shop's name wears two ears, like the bear
// and like every product; at the foot of the page he looks over the edge.

import Image from "next/image";
import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { lineInTheSun } from "../../t6/skin";
import { KurdishLetters } from "../kurdish";
import { MySize } from "../my-size";
import { wearSkin } from "../skin";
import { tell } from "../tell";
import { HEAD, PHOTOS } from "./bear";

const EARS = ".eared::before,.eared::after{content:\"\";position:absolute;z-index:-1;top:calc(var(--ear)*-.42);width:var(--ear);aspect-ratio:1;border-radius:50%;background:inherit}.eared::before{left:var(--in)}.eared::after{right:var(--in)}";
const SKIN = `${wearSkin(900)}${lineInTheSun("rgb(255 196 60 / .7)")}${findingCss({ photo: "3/4", corner: "1.75rem", weight: 900, box: "1.75rem" })}
${EARS}
.eared{position:relative;isolation:isolate}
.ear{width:27%;height:auto;transition:transform .45s cubic-bezier(.3,2.2,.5,1)}
.ear-l{left:3%;top:-2.1rem;transform:rotate(-8deg);transform-origin:70% 100%}
.ear-r{right:3%;top:-2.1rem;transform:rotate(8deg);transform-origin:30% 100%}
@media (min-width:1024px){.ear-l,.ear-r{top:-3.1rem}}
@media (hover:hover){.group:hover .ear-l{transform:rotate(-24deg) translateY(-6%)}.group:hover .ear-r{transform:rotate(24deg) translateY(-6%)}}
@keyframes ear-up{from{translate:0 75%}to{translate:0 0}}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){.ear{animation:ear-up linear both;animation-timeline:view();animation-range:entry 10% entry 130%}}}
[data-product-scene=bear] [data-scene-sheet]{--ear:4.6rem;--in:2.1rem}
[data-product-scene=bear] [data-scene-sheet]::before,[data-product-scene=bear] [data-scene-sheet]::after{content:"";position:absolute;pointer-events:none;top:-1.9rem;width:var(--ear);aspect-ratio:1;border-radius:50%;background:var(--bk-surface);clip-path:inset(0 0 2rem)}
[data-product-scene=bear] [data-scene-sheet]::before{left:var(--in)}
[data-product-scene=bear] [data-scene-sheet]::after{right:var(--in)}
[data-bear-outfits]{border-radius:0 0 2.25rem 2.25rem}[data-photo-ask]{border-radius:2.25rem}
@media (min-width:1024px){[data-bear-outfits]{border-radius:0 0 5rem 5rem}[data-hand-spans],[data-photo-ask]{border-radius:5rem}[data-photo-ask]{margin-top:1rem}}
@media (min-width:1024px){[data-product-scene=bear] [data-scene-sheet]::before,[data-product-scene=bear] [data-scene-sheet]::after{display:none}}
`;

export function ShibrHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="shibr" className={cn("z-40 w-full text-bk-ink", h.overHero ? "absolute inset-x-0 top-0 text-[#361200]" : "relative bg-bk-surface")}>
      <style href="bk-t7_shibr" precedence="bk-sections">{SKIN}</style>
      <KurdishLetters locale={h.locale} />
      <MySize tenantId={p.ctx.tenant.id} />
      <div className={cn("relative z-20 mx-auto grid h-[4.5rem] max-w-[100rem] grid-cols-[1fr_auto_1fr] items-center px-3 pt-1 lg:h-28 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-bold" />
        </div>
        <ShopName h={h} className="eared rounded-full bg-[#4a1c00] px-5 pb-1.5 pt-1 text-[1.35rem] font-black text-[#ffe9a8] [--ear:1.35rem] [--in:.5rem] lg:px-8 lg:pb-2 lg:pt-1 lg:text-[1.875rem] lg:leading-normal lg:[--ear:2.1rem] lg:[--in:.9rem]" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function ShibrFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="relative isolate pt-28 text-[#ffe9a8] lg:pt-44"
      nameClassName="text-5xl font-black leading-[1.35] lg:text-8xl lg:leading-[1.35]"
      buttonClassName="bg-[#ffc21a] text-[#4a1c00]"
      ask={tell(p.ctx.runtime.locale, "راسلنا واتساب", "Message us on WhatsApp", "لە واتسئاپ بنووسە")}
    >
      <Image src={HEAD.file} alt="" width={HEAD.w} height={HEAD.h} sizes="(min-width:1024px) 22rem, 14rem" className="absolute left-1/2 top-3 -z-20 w-56 -translate-x-1/2 lg:w-[22rem]" />
      <div className="absolute inset-0 top-28 -z-10 rounded-t-[2.5rem] bg-[#4a1c00] lg:top-44 lg:rounded-t-[4rem]" />
    </LookFooterFrame>
  );
}
