"use client";

import type { CSSProperties } from "react";
import { nameWidth } from "../../../helpers/name-width";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot, MenuPhoto } from "../chrome.client";
import { rootOf } from "../look-root";
import { Art, photosOf } from "../scene";
import { FRAME, LENSES } from "./lens-shape";

const photo = photosOf("t5_lens");
const S = rootOf("lens");

// At the foot the shop's name is washed out by the sun, except behind the
// glasses that lie on it.
const CSS = `
${S}{--t4-head:700;--t4-face:1.1;--line5:1.3;--round-line:1rem;--t4-corner:1.1rem;--t4-photo:1/.88;--count5:var(--bk-accent);--count5-ink:#15130f;--foot5:#eadfc9;--foot5-ink:#15130f;--name5:#15130f;--tape5:#f2a02c;--ask5:#15130f;--ask5-ink:#f7f2e8;--menu5-foot:#eadfc9}
${S} [data-latin]{--t4-face:1.06}
.bk-lf{position:relative;display:grid;place-items:center;--t4-foot:clamp(6rem,40vw,22rem);font-size:min(var(--t4-foot),calc(min(100vw - 2.5rem,72rem)/(var(--ems)*1.12)));font-family:var(--bk-font-display);font-weight:700;line-height:1.5;white-space:nowrap;padding-block:.1em}
.bk-lf h2{opacity:.16}
.bk-lf-pair{position:absolute;left:50%;top:50%;width:min(100vw - 1.5rem,2.95em);aspect-ratio:${FRAME};translate:-50% calc(-50% + .04em)}
.bk-lf-pair p{position:absolute;inset:0;display:grid;place-content:center;clip-path:${LENSES};background:rgb(255 176 60/.42)}
.bk-lf-pair p span{translate:0 -.04em}
.bk-lf-pair img{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(1rem 1.3rem .5rem rgb(91 82 63/.42))}
@media (min-width:1024px){${S} [data-photo-ask] img{object-position:0 22%}}
`;

function NameThroughGlasses({ name }: { name: string }) {
  return (
    <div className="bk-lf" style={{ "--ems": nameWidth(name) } as CSSProperties}>
      <h2>{name}</h2>
      <div className="bk-lf-pair" aria-hidden="true">
        <p>
          <span>{name}</span>
        </p>
        <Art tall={photo("frame")} vw={[94, 60]} />
      </div>
    </div>
  );
}

export const LensHeader = (props: LookHeaderProps) => (
  <Bar
    {...props}
    look="lens"
    css={CSS}
    menuArt={<MenuPhoto src={photo("light-amber")} from={84} />}
  />
);
export const LensFooter = (props: LookFooterProps) => <Foot {...props} drawName={(name) => <NameThroughGlasses name={name} />} />;
