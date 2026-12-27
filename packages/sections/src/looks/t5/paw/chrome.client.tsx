"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot, MenuPhoto } from "../chrome.client";
import { rootOf } from "../look-root";
import { Art, photosOf, Scene } from "../scene";

const photo = photosOf("t5_paw");
const S = rootOf("paw");

// The cat of the opening looks over the foot of every page, and blinks.
const CSS = `
${S}{--t4-head:800;--line5:1.24;--panel5:2rem;--round-line:1.25rem;--t4-corner:1.5rem;--count5:var(--bk-primary);--count5-ink:var(--bk-on-primary);--foot5:#2c0f66;--foot5-ink:#fff;--name5:#ff8a1f;--wa5:#ff8a1f;--wa5-ink:#2a0f5c;--ask5:#ff8a1f;--ask5-ink:#2a0f5c;--menu5-foot:var(--foot5)}
${S} [data-latin]{--t4-face:1.07}
.bk-pf{position:relative;height:clamp(7.5rem,33vw,19rem);margin:-3.25rem -1.25rem 2.5rem;overflow:hidden;background:var(--bk-secondary)}
.bk-pf-cat{position:absolute;top:8%;left:50%;width:clamp(17rem,74vw,42rem);translate:-50% 0}
.bk-pf-cat img{display:block;width:100%;height:auto}
.bk-pf-cat picture+picture img{position:absolute;left:26.6%;top:9.2%;width:40.7%;opacity:0;animation:bk-pf-blink 6s infinite}
@keyframes bk-pf-blink{0%,94%{opacity:0}95.5%,97.5%{opacity:1}99%{opacity:0}}
@media (min-width:900px){.bk-pf{margin:-5rem -2.5rem 4rem}}
@media (prefers-reduced-motion:reduce){.bk-pf-cat picture+picture img{animation:none}}
`;

function PeekingCat() {
  return (
    <div className="bk-pf" aria-hidden="true">
      <Scene tall={photo("violet")} />
      <div className="bk-pf-cat">
        <Art tall={photo("cat-cut")} vw={[74, 42]} />
        <Art tall={photo("cat-eyes")} vw={[31, 18]} />
      </div>
    </div>
  );
}

export const PawHeader = (props: LookHeaderProps) => (
  <Bar
    {...props}
    look="paw"
    css={CSS}
    menuArt={<MenuPhoto src={photo("cat")} from={68} />}
  />
);
export const PawFooter = (props: LookFooterProps) => <Foot {...props} art={<PeekingCat />} />;
