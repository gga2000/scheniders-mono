// The jeweller's lens on the pages after an order. It lies on the velvet as it
// does over the jewels of the shop's opening, and what it shows large is the
// page's own word: the thanks, where the order is, that the bag is empty.

import { READS_RTL, ROOT } from "../order-parts";
import { sweptWide, velvet } from "./velvet";

/** The photo of the lens around a glass with the radius `--R` (see TRAY in
 *  skin.tsx). The middle of the glass is at 70.36% and 29.17% of it, and the
 *  handle points to the side the page is read to. */
const PHOTO =
  'content:"";position:absolute;left:calc(var(--R)*-1.451);top:calc(var(--R)*-.0321);width:calc(var(--R)*3.4835);aspect-ratio:1670/1683;transform-origin:70.36% 29.17%;pointer-events:none';

/** The cloth under the glass, larger than around it, and the light on the glass. */
const CLOTH = `${velvet("m", "var(--table,var(--bk-surface))")};background-size:auto,250% auto,250% auto;background-position:0 0,40% 62%,40% 62%`;
const SHINE =
  "radial-gradient(70% 45% at 30% 12%,rgb(255 255 255/.3),transparent 70%),radial-gradient(closest-side,transparent 78%,color-mix(in srgb,var(--shade) 42%,transparent))";

/** What the longest line measures at 1em, and how high the lines stand. */
const WIDE = "(var(--fit-a) - var(--fit-w))";
const HIGH = "var(--stack)*var(--line)*1em";
/** The letters at which the block of lines, from corner to corner, spans the
 *  glass but for a rim. */
const SPAN = `clamp(1em,1em*tan(atan2(var(--R)*1.78,${WIDE}/cos(atan2(${HIGH},${WIDE})))),var(--R)*1.1)`;

/** The page's title `h1` under the lens. Its lines have one size: the hidden
 *  copies that measure them (helpers/fit.tsx) share one column, so the longest
 *  line decides for all. */
export const underLens = (h1: string) => {
  const mirrored = `${h1.replace(ROOT, `${ROOT}:not(:has([data-dressed]${READS_RTL}))`)}`;
  const line = `${h1} .fit:nth-child(n):nth-child(n):nth-child(n)>span`;
  return `
${h1}{position:relative;flex:none;width:calc(var(--R)*2);height:calc(var(--R)*2);padding:0;text-align:center}
${h1}::before{${PHOTO};background:url(/looks/t1/lens-shadow.webp) 0 0/100% 100%;translate:calc(var(--R)*.17) calc(var(--R)*.2)}
${h1}::after{${PHOTO};background:url(/looks/t1/lens.webp) 0 0/100% 100%}
${mirrored}::before,${mirrored}::after{transform:scaleX(-1)}
${h1}>span{position:absolute;left:calc(var(--R)*.053);top:calc(var(--R)*.069);width:calc(var(--R)*1.9);height:calc(var(--R)*1.9);display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;border-radius:50%;overflow:hidden;container-type:inline-size;${CLOTH}}
${h1}>span::after{content:"";position:absolute;inset:0;border-radius:50%;background:${SHINE}}
${h1} .fit{display:contents;font-size:.625rem}
${line}>span{margin:0;padding:0;font-size:${SPAN};text-shadow:${sweptWide(0.0425)}}
@supports not (font-size:calc(1px*tan(atan2(1px,1px)))){${line}>span{font-size:calc(var(--R)*1.6/(var(--longest)*.62))}}
`;
};
