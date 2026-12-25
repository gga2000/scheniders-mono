// The machine's small screen: words in lit dots. Its letters are part of the
// machine, like its photos, so they come with the look and not from the
// shop's own fonts. They hold no Kurdish ones: a line that has any stays
// whole in the look's display font.

import type { CSSProperties } from "react";
import { cn } from "../../../helpers/utils";
import { emWidth } from "../../t3/mist/letters";

const KURDISH = /[ەێۆڵڕڤگچپژک]/;
const FILES = "/look-fonts/handjet-v23";

export const LED_CSS = `
@font-face{font-family:"Dugma Screen";font-weight:600;font-display:swap;src:url(${FILES}/arabic.woff2) format("woff2");unicode-range:U+0600-06FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC}
@font-face{font-family:"Dugma Screen";font-weight:600;font-display:swap;src:url(${FILES}/latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+2000-200B,U+2010-206F,U+2212}
`;

/** How wide a line comes out on the screen, in em. */
export const ledWidth = (text: string) => emWidth(text) * (KURDISH.test(text) ? 0.9 : 0.74);

export function Led({ children, className, style }: { children: string; className?: string; style?: CSSProperties }) {
  return (
    <span
      dir="auto"
      className={cn("block whitespace-nowrap font-semibold leading-none text-[#a8ffd3] [text-shadow:0_0_.35em_rgb(60_255_160/.75)]", className)}
      style={{ fontFamily: KURDISH.test(children) ? "var(--bk-font-display)" : '"Dugma Screen", var(--bk-font-display)', ...style }}
    >
      {children}
    </span>
  );
}
