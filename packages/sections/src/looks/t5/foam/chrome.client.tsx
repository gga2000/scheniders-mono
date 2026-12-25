"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot } from "../chrome.client";
import { rootOf } from "../look-root";
import { photosOf, Scene } from "../scene";

const photo = photosOf("t5_foam");
const S = rootOf("foam");

// Every page ends in the foam it was shaved with.
const CSS = `
${S}{--t4-head:900;--t4-face:.9;--line5:1.1;--panel5:1.6rem;--round-line:.9rem;--t4-corner:.9rem;--foot5:#003a61;--foot5-ink:#04324f;--name5:#04324f;--wa5:#04324f;--wa5-ink:#fff;--sheet:#fff;--sheet-alt:#e3f0f9;--sheet-ink:#04324f;--icon5:#fff}
${S} .t5-foot{padding-top:clamp(11rem,52vw,24rem)}
.bk-ff{position:absolute;inset:0;z-index:-1}
.bk-ff img{object-position:50% 0}
`;

export const FoamHeader = (props: LookHeaderProps) => <Bar {...props} look="foam" css={CSS} dark />;
export const FoamFooter = (props: LookFooterProps) => (
  <Foot
    {...props}
    art={
      <div className="bk-ff" aria-hidden="true">
        <Scene tall={photo("wall")} wide={photo("wall-wide")} />
      </div>
    }
  />
);
