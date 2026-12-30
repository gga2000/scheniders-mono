"use client";

// Shal's header and footer. At home the shop's name lies on the silk itself
// and turns pale when a dark colour runs through it. The page ends in more
// of the same silk, dyed deep, with a scarf's wave for an edge.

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
import { HANGS, RISES, SAMPLE, waveMask } from "./cut";

const SKIN = `${wearSkin(700)}${lineInTheSun("rgb(243 234 255 / .85)")}${findingCss({ photo: "3/4", corner: "1.25rem", weight: 700, box: "1.5rem" })}
${SAMPLE}@property --wave{syntax:"<length>";inherits:true;initial-value:0px}
.scarf-photo{${waveMask("1.5rem")}}
@keyframes scarf-run{from{--wave:0px}to{--wave:calc(100cqw)}}
@keyframes scarf-sway{0%{--wave:0px}35%{--wave:30px}70%{--wave:-14px}100%{--wave:0px}}
@media (hover:hover) and (prefers-reduced-motion:no-preference){.group:hover .scarf-photo{animation:scarf-sway 1.7s ease-in-out}}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference) and (hover:none){.scarf-photo{animation:scarf-run linear both;animation-timeline:view()}}}
[data-store-root] ${SHELVES} li .tabular-nums{line-height:1.8}
.on-silk{transition:color .35s}
[data-store-root]:has([data-silk-touch][data-pale~=left]) .on-silk[data-end=left],[data-store-root]:has([data-silk-touch][data-pale~=right]) .on-silk[data-end=right]{color:#fbf7ff}
[data-product-scene=silk] [data-scene-sheet]::before{content:"";position:absolute;inset-inline:0;bottom:calc(100% - 1px);height:1.75rem;background:var(--bk-surface);-webkit-mask:${RISES} 0 0/100% 100%;mask:${RISES} 0 0/100% 100%}
[data-product-scene=silk] [data-scene-sheet]{margin-top:0}
[data-store-root] [data-fabric-sheer]::after,[data-store-root] [data-photo-ask]::before{content:"";position:absolute;inset-inline:0;height:var(--ribbon,1.6rem);background:var(--bk-surface);pointer-events:none}
[data-store-root] [data-fabric-sheer]::after{bottom:-1px;-webkit-mask:${RISES} 0 0/100% 100%;mask:${RISES} 0 0/100% 100%}
[data-store-root] [data-photo-ask]::before{top:-1px;-webkit-mask:${HANGS} 0 0/100% 100%;mask:${HANGS} 0 0/100% 100%}
.silk-foot{-webkit-mask:${RISES} 0 0/100% 2.5rem no-repeat,linear-gradient(#000 0 0) 0 2.45rem/100% 100% no-repeat;mask:${RISES} 0 0/100% 2.5rem no-repeat,linear-gradient(#000 0 0) 0 2.45rem/100% 100% no-repeat}
@media (min-width:1024px){[data-store-root]{--ribbon:3rem}[data-product-scene=silk] [data-scene-sheet]::before{display:none}
.silk-foot{-webkit-mask:${RISES} 0 0/100% 6rem no-repeat,linear-gradient(#000 0 0) 0 5.9rem/100% 100% no-repeat;mask:${RISES} 0 0/100% 6rem no-repeat,linear-gradient(#000 0 0) 0 5.9rem/100% 100% no-repeat}}
`;

export function ShalHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header data-look-header="shal" className={cn("z-40 w-full text-bk-ink", h.overHero ? "absolute inset-x-0 top-0" : "relative bg-bk-surface")}>
      <style href="bk-t7_shal" precedence="bk-sections">{SKIN}</style>
      <KurdishLetters locale={h.locale} />
      <div className={cn("relative z-20 mx-auto flex h-[4.5rem] max-w-[100rem] items-center gap-2 px-4 lg:h-28 lg:gap-10 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div data-end={h.rtl ? "right" : "left"} className={cn("flex min-w-0 items-center gap-2 lg:gap-10", h.overHero && "on-silk")}>
          <ShopName h={h} className="text-start text-[1.7rem] font-bold lg:text-[2.6rem]" />
          <NavRow h={h} className="[direction:ltr]" linkClassName="text-base font-semibold" />
        </div>
        <div data-end={h.rtl ? "left" : "right"} className={cn("ms-auto flex items-center", h.overHero && "on-silk")}>
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
          <MenuButton h={h} className="lg:hidden" />
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function ShalFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="relative isolate pt-10 text-[#f4eefc] lg:pt-24"
      nameClassName="text-6xl font-bold leading-[1.5] lg:text-9xl lg:leading-[1.5]"
      buttonClassName="bg-[#f4eefc] text-[#2b0c4d]"
      ask={tell(p.ctx.runtime.locale, "راسلينا واتساب", "Message us on WhatsApp", "لە واتسئاپ بنووسە")}
    >
      <div className="silk-foot absolute inset-0 -z-10 overflow-hidden bg-[#6a2fc0]">
        <ScenePhoto src="/example-products/looks/t7_shal/cloth.webp" wide="/example-products/looks/t7_shal/cloth-wide.webp" className="mix-blend-multiply" />
      </div>
    </LookFooterFrame>
  );
}
