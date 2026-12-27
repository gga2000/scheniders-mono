"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { isLatin } from "../../t4/shell/name-fit";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot, MenuPhoto } from "../chrome.client";
import { useNameWidths } from "../foot-name";
import { rootOf } from "../look-root";
import { Art, photosOf } from "../scene";

const photo = photosOf("t5_deech");
const S = rootOf("deech");

// Every page ends with him standing on the shop's name, the way he would
// stand on a wall to wake the street. The menu and a category's top stand on
// photos, so they keep the look's colours in a shop that changes its own; the
// bar's words go dark when its colour is light.
const CSS = `
${S}{--t4-head:700;--line5:1.24;--panel5:2rem;--round-line:1.25rem;--t4-corner:1.5rem;--foot5:#7d2208;--foot5-ink:#fff;--name5:#fff;--wa5:#ffc22e;--wa5-ink:#3a1206;--ask5:#ffc22e;--ask5-ink:#3a1206;--sheet:#fff6e6;--sheet-alt:#f7e3c6;--sheet-ink:#3a1206;--sheet-act:#c8431a;--sheet-act-ink:#fff;--count5:#ffc22e;--count5-ink:#3a1206;--tape5:#7d2208;--menu5:#c14d32;--menu5-ink:#fff;--menu5-foot:#7d2208}
@supports (color:oklch(from red l c h)){${S} .t5-head{color:oklch(from var(--bk-secondary) calc((.62 - l)*1000) 0 0)}}
${S} .bk-cat5{color:#fff}
${S} .bk-cat5::before{background:#a9330f}
${S} [data-latin]{--t4-face:1.07}
.bk-df{padding-top:clamp(9rem,49vw,19rem)}
.bk-df-bird{display:inline-block;width:0;height:0;position:relative}
.bk-df-bird img{position:absolute;bottom:calc((var(--rise) - .035)*1em);right:.1em;width:clamp(9rem,46vw,18rem);height:auto;aspect-ratio:820/1090;max-width:none;transform:scaleX(-1);pointer-events:none}
.bk-df[data-latin] .bk-df-bird img{right:auto;left:.1em;transform:none}
`;

/** How high the letters he stands on reach, in ems, before they are measured. */
const RISE = 0.6;
/** He stands on the first letters of the name. */
const STANDS_ON = 2;

function NameUnderHim({ name }: { name: string }) {
  const { ref, style } = useNameWidths<HTMLHeadingElement>(name);
  const [rise, setRise] = useState(RISE);
  useEffect(() => {
    const pen = document.createElement("canvas").getContext("2d");
    if (!pen) return;
    const measure = () => {
      if (!ref.current) return;
      const { fontWeight, fontFamily } = getComputedStyle(ref.current);
      pen.font = `${fontWeight} 100px ${fontFamily}`;
      setRise(pen.measureText(name.trim().slice(0, STANDS_ON)).actualBoundingBoxAscent / 100);
    };
    measure();
    document.fonts.addEventListener("loadingdone", measure);
    return () => document.fonts.removeEventListener("loadingdone", measure);
  }, [name, ref]);

  return (
    <h2 ref={ref} className="t4-foot-name bk-df" data-latin={isLatin(name) || undefined} style={{ ...style, "--rise": rise } as CSSProperties}>
      <span className="bk-df-bird" aria-hidden="true">
        <Art tall={photo("stand")} vw={[46, 20]} />
      </span>
      {name}
    </h2>
  );
}

export const DeechHeader = (props: LookHeaderProps) => (
  <Bar {...props} look="deech" css={CSS} dark menuArt={<MenuPhoto src={photo("hour-10")} from={46} />} />
);
export const DeechFooter = (props: LookFooterProps) => <Foot {...props} drawName={(name) => <NameUnderHim name={name} />} />;
