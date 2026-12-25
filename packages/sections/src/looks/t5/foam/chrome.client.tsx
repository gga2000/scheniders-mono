"use client";

import { ShopName } from "../../t4/shell/shop-name";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot } from "../chrome.client";
import { rootOf } from "../look-root";
import { Art, photosOf, Scene } from "../scene";

const photo = photosOf("t5_foam");
const S = rootOf("foam");

// Every page ends in the foam: the shop's name stands in it, and the rest of
// the foot is written on it. Its typeface is drawn small for its size, so all
// but the titles are set larger.
const CSS = `
${S}{--t4-head:900;--t4-face:.9;--line5:1.1;--panel5:1.6rem;--round-line:.9rem;--t4-corner:.9rem;--foot5:#04324f;--foot5-ink:#04324f;--name5:#fff;--wa5:#04324f;--wa5-ink:#fff;--sheet:#fff;--sheet-alt:#e3f0f9;--sheet-ink:#04324f;--sheet-act:#04324f;--sheet-act-ink:#fff;--icon5:#fff;--tape5:#1677b0;--menu5-foot:#e6ebf0;--menu5-foot-ink:#04324f}
${S} [data-latin]{--t4-face:.8}
${S}{word-spacing:.17em;font-size-adjust:.45}
${S} :is(button,input,select,textarea){font-size-adjust:inherit;word-spacing:inherit}
${S} :is(h1,h2,.material-symbols-outlined,.t5-mark,.t4-menu-name,.t4-menu-cats a,.t4-menu-links:first-child a){font-size-adjust:none;word-spacing:.09em}
${S} .t4-menu-foot{--bk-primary:#04324f;--bk-on-primary:#fff}
.bk-fm{margin-top:.5rem}
.bk-fm::after{content:"";display:block;height:60rem;margin-top:-1px;background:#e6ebf0}
.bk-ff-wall{position:absolute;inset:0 0 auto;height:min(36rem,100%);z-index:-1}
.bk-ff-name{position:relative}
.bk-ff-name h2{position:relative;text-shadow:.03em .05em .09em rgb(2 22 36/.45)}
.bk-ff{position:absolute;left:50%;top:calc(100% - var(--dip5));width:var(--foam5);--foam5:185vw;--dip5:18vw;translate:-50% 0}
.bk-ff::before{content:"";position:absolute;inset:40% 0 -60rem;background:#e6ebf0}
.bk-ff img{position:relative;display:block;width:100%;height:auto;aspect-ratio:1200/1741}
${S} .t5-foot-in>:not(.bk-ff-name){position:relative;z-index:1}
${S} .t5-foot-row{margin-top:clamp(5rem,27vw,9rem)}
${S} .t5-foot :is(.t5-foot-cols a,.t5-foot-say,.t5-foot-reach p,.t5-foot-rights){font-weight:600;opacity:1}
@media (min-width:760px){.bk-ff{--foam5:max(100vw,90rem);--dip5:9vw}.bk-ff img{aspect-ratio:2200/1042}${S} .t5-foot-row{margin-top:10vw}}
`;

function NameInFoam({ name }: { name: string }) {
  return (
    <div className="bk-ff-name">
      <ShopName as="h2" place="foot" name={name} />
      <div className="bk-ff" aria-hidden="true">
        <Art tall={photo("foam-edge")} wide={photo("foam-edge-wide")} vw={[185, 100]} />
      </div>
    </div>
  );
}

export const FoamHeader = (props: LookHeaderProps) => (
  <Bar
    {...props}
    look="foam"
    css={CSS}
    dark
    menuArt={
      <div className="bk-fm">
        <Art tall={photo("foam-edge")} eager />
      </div>
    }
  />
);
export const FoamFooter = (props: LookFooterProps) => (
  <Foot
    {...props}
    drawName={(name) => <NameInFoam name={name} />}
    art={
      <div className="bk-ff-wall" aria-hidden="true">
        <Scene tall={photo("petrol")} vw={[140, 100]} />
      </div>
    }
  />
);
