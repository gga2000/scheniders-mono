import { RTL, T4_ROOT } from "./base.styles";
import { keptPage } from "./kept-page.styles";
import { readyParts, STRIP } from "./ready-parts.styles";

/** What stands in these looks and is not drawn by them: the library's own
 *  parts, and the product page of a shop that kept its old one. The line of
 *  words that runs begins at the right in Arabic, like the one over the header. */
export const BORROWED_CSS = `${readyParts(T4_ROOT)}${T4_ROOT}${RTL} ${STRIP}>section{display:flex;justify-content:flex-end}
${T4_ROOT}${RTL} ${STRIP} .animate-marquee{flex:none;animation-name:t4-line}
${T4_ROOT}${RTL} ${STRIP} .animate-marquee>span{flex-direction:row-reverse}
${keptPage(T4_ROOT)}`;
