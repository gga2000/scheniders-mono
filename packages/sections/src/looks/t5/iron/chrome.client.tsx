"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot, MenuPhoto } from "../chrome.client";
import { rootOf } from "../look-root";
import { photosOf, Scene } from "../scene";
import { painted } from "./paint";

const photo = photosOf("t5_iron");
const S = rootOf("iron");

// Its Arabic typeface sets figures of one width far apart, so the figures
// keep their own widths. Every page ends on the face of a plate, with the
// shop's name raised on it the way a maker casts his.
const CSS = `
${S}{--t4-head:900;--line5:1.16;--round5:3px;--round-act:3px;--panel5:4px;--round-line:3px;--t4-corner:3px;--number5:Rubik,var(--bk-font-display);--foot5:#12100f;--foot5-ink:#fff1e6;--sheet:#fff1e6;--sheet-alt:#f5ddca;--sheet-ink:#1f0f09;--icon5:#ff7a45;--menu5-foot:#12100f;--ask5-shade:0 0 .5em rgb(58 12 4/.8),0 0 .16em rgb(58 12 4/.4)}
${S} [data-latin]{--t4-face:1.1}
${S} :is(.tabular-nums,.t5-foot-tel){font-variant-numeric:normal}
.bk-if{position:absolute;inset:0;z-index:-1}
.bk-if::after{content:"";position:absolute;inset:0;background:linear-gradient(rgb(12 9 8/.1),rgb(12 9 8/.72) 46%)}
${S} .t5-foot .t4-foot-name{${painted("max(34rem,64vw) auto")};padding-bottom:.1em;filter:drop-shadow(-1px -1px 0 rgb(255 236 214/.55)) drop-shadow(2px 3px 0 rgb(0 0 0/.85)) drop-shadow(.6rem .9rem .5rem rgb(0 0 0/.75))}
`;

export const IronHeader = (props: LookHeaderProps) => (
  <Bar
    {...props}
    look="iron"
    css={CSS}
    dark
    menuArt={<MenuPhoto src={photo("room")} from={60} />}
  />
);
export const IronFooter = (props: LookFooterProps) => (
  <Foot
    {...props}
    art={
      <div className="bk-if" aria-hidden="true">
        <Scene tall={photo("iron")} vw={[180, 100]} />
      </div>
    }
  />
);
