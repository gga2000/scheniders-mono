"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot } from "../chrome.client";
import { rootOf } from "../look-root";
import { Art, photosOf } from "../scene";
import { DIAL, HOUR_GLOW, MINUTE_GLOW, whole } from "./hands";
import { useMinute } from "./use-minute";

const photo = photosOf("t5_dial");
const S = rootOf("dial");

// The name at the foot is painted with what glows on the hands at night, and
// in the menu the watch itself glows. Places are in percent of the photo.
const CSS = `
${S}{--t4-head:800;--t4-face:1.12;--line5:1.2;--panel5:.5rem;--round-line:4px;--t4-corner:4px;--t4-photo:4/5;--foot5:#07261b;--foot5-ink:#efe9da;--name5:#d2ffe6;--menu5:#041a12;--menu5-foot:#07261b;--t4-menu-on:#efe9da;--t4-menu-on-ink:#07261b}
${S} .t5-foot .t4-foot-name,${S} .t4-menu-name{text-shadow:0 0 .04em rgb(150 255 205/.8),0 0 .15em rgb(40 230 140/.5),0 0 .55em rgb(20 190 110/.45)}
${S} .t4-menu-name{color:var(--name5)}
.bk-dm{--w:min(122vw,46rem);left:calc(50% - var(--w)*.4697);width:var(--w)}
.bk-dm>picture:first-child img{filter:brightness(.36)}
.bk-dm>picture+picture img{position:absolute;left:46.97%;top:50.07%;width:75%;translate:-50% -50%}
.bk-dm svg{position:absolute;left:46.97%;top:50.07%;width:73.7%;translate:-50% -50%;overflow:visible;fill:#d2ffe6;filter:drop-shadow(0 0 6px #8dffb8)}
`;

/** The watch in the dark, at the time it is in Baghdad. */
function NightWatch() {
  const minutes = useMinute() ?? 0;
  return (
    <div className="bk-dm">
      <Art tall={photo("head")} vw={[122, 60]} eager />
      <Art tall={photo("lume")} vw={[92, 45]} eager />
      <svg viewBox={`${-DIAL} ${-DIAL} ${DIAL * 2} ${DIAL * 2}`}>
        <polygon points={whole(HOUR_GLOW)} transform={`rotate(${minutes / 2})`} />
        <polygon points={whole(MINUTE_GLOW)} transform={`rotate(${(minutes % 60) * 6})`} />
        <circle r={DIAL * 0.03} />
      </svg>
    </div>
  );
}

export const DialHeader = (props: LookHeaderProps) => <Bar {...props} look="dial" css={CSS} menuArt={<NightWatch />} />;
export const DialFooter = (props: LookFooterProps) => <Foot {...props} />;
