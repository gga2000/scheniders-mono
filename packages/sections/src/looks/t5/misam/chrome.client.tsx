"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot, MenuPhoto } from "../chrome.client";
import { FootName } from "../foot-name";
import { rootOf } from "../look-root";
import { Art, photosOf } from "../scene";

const photo = photosOf("t5_misam");
const S = rootOf("misam");

// The bar takes the colour of the wrist below it. Every page ends with the
// arm laid out under the shop's name. The menu and a category's top stand on
// photos, so they keep the look's colours in a shop that changes its own.
const CSS = `
${S}{--t4-head:800;--line5:1.24;--panel5:.5rem;--round-line:.35rem;--t4-corner:.35rem;--round5:.5rem;--foot5:#5b191b;--foot5-ink:#fff;--name5:#fff;--wa5:#fff;--wa5-ink:#6b1f22;--sheet:#f7f1e6;--sheet-alt:#e8dcc7;--sheet-ink:#1d1a16;--sheet-act:#8a1f2d;--sheet-act-ink:#fff;--count5:#fff;--count5-ink:#6d2a2b;--tape5:#5b191b;--menu5:#6d3535;--menu5-ink:#efe6d6;--menu5-foot:#4b1416}
${S} .bk-cat5{color:#efe6d6}
${S} .bk-cat5::before{background:#6d3535}
${S} .t5-head{transition:background-color .45s,color .3s}
${S}:has(.bk-tw-room[data-on="1"]) .t5-head{background:#35496c}
${S}:has(.bk-tw-room[data-on="2"]) .t5-head{background:#b36638}
${S}:has(.bk-tw-room[data-on="3"]) .t5-head{background:#cdbcab;color:#1d1a16;--count5:#1d1a16;--count5-ink:#fff}
.bk-mf{position:relative}
.bk-mf::before{content:"";position:absolute;z-index:-1;inset:-3.25rem -50vw 0;background:linear-gradient(#6f3435,#692c2d 55%,#5b191b)}
.bk-mf-arm{position:relative;height:58vw;margin:-9vw calc(50% - 50vw) 0}
.bk-mf-arm img{position:absolute;left:0;bottom:0;width:112vw;max-width:none;height:auto;-webkit-mask:linear-gradient(transparent 18%,#000 38%,#000 88%,transparent);mask:linear-gradient(transparent 18%,#000 38%,#000 88%,transparent)}
.bk-mf h2{position:relative;z-index:1}
${S} .bk-cat5{justify-content:flex-start;min-height:clamp(17rem,79vw,31rem)}
${S} .bk-cat5-art{top:auto;height:56.25vw;-webkit-mask:linear-gradient(transparent,#000 34%);mask:linear-gradient(transparent,#000 34%)}
@media (min-width:700px){${S} .bk-cat5-art{right:auto;width:58vw;height:32.6vw;-webkit-mask:linear-gradient(transparent,#000 34%),linear-gradient(90deg,#000 76%,transparent);mask:linear-gradient(transparent,#000 34%),linear-gradient(90deg,#000 76%,transparent);-webkit-mask-composite:source-in;mask-composite:intersect}${S} .bk-cat5{justify-content:center}${S} .bk-cat5-art[class*=scale]{left:auto;right:calc(50% - 50vw)}}
@media (min-width:900px){.bk-mf::before{top:-5rem}.bk-mf-arm{height:33vw;margin-top:-7vw}.bk-mf-arm img{width:70vw;-webkit-mask:linear-gradient(transparent 18%,#000 38%,#000 88%,transparent),linear-gradient(90deg,#000 72%,transparent);mask:linear-gradient(transparent 18%,#000 38%,#000 88%,transparent),linear-gradient(90deg,#000 72%,transparent);-webkit-mask-composite:source-in;mask-composite:intersect}}
@media (prefers-reduced-motion:reduce){${S} .t5-head{transition:none}}
`;

function NameOverArm({ name }: { name: string }) {
  return (
    <div className="bk-mf">
      <FootName name={name} />
      <div className="bk-mf-arm" aria-hidden="true">
        <Art tall={photo("arm")} vw={[112, 100]} />
      </div>
    </div>
  );
}

export const MisamHeader = (props: LookHeaderProps) => (
  <Bar {...props} look="misam" css={CSS} dark menuArt={<MenuPhoto src={photo("rest-0")} from={41} />} />
);
export const MisamFooter = (props: LookFooterProps) => <Foot {...props} drawName={(name) => <NameOverArm name={name} />} />;
