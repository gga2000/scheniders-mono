// =====================================================================
// The end of every page of the Lapis look
// =====================================================================
// The jeweller's card lies on the velvet: how to reach the shop, and below
// it, line by line like on the receipts, where else to go in it. The shop's
// name lies in gold beside it, or on a phone under it, and the cloth falls
// into folds there.
//
// The card is as long as what is printed on it. Its parts are the footer's
// own, one under the other, and the sheet is drawn behind all of them.
// =====================================================================

import { lead } from "../title-face";
import { ON_PAPER, PAPER, SHEET } from "./paper";
import { drape, sweptWide } from "./velvet";

const FOOT = ".t1-foot";
/** What is printed on the card. */
const PRINTED = ":is(.t1-foot-reach,.t1-foot-cols,.t1-foot-news)";
const GROUND = "var(--cloth,var(--bk-surface))";

export const ENDING_CSS = `
${FOOT}{--in:1.25rem;--at:.5rem;--on-foot:var(--bk-ink);--foot-go:var(--bk-primary);--on-foot-go:var(--bk-on-primary);--foot-r:var(--bk-radius-input);${PAPER};position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(5,auto);padding-top:2.5rem;${drape("m", "38%", GROUND)}}
[data-bk-scheme=light] ${FOOT}{--cloth:color-mix(in srgb,var(--bk-ink) 11%,var(--bk-surface))}
[data-bk-scheme=dark] ${FOOT}{--hole:color-mix(in srgb,var(--bk-surface) 52%,#000)}
[data-bk-scheme=dark] ${FOOT} .t1-foot-news{--foot-go:var(--bk-button-on-ink);--on-foot-go:var(--bk-words-on-ink-button)}
:is(.t1-foot-main,.t1-foot-id){display:contents}
${FOOT}::before{content:"";grid-area:1/1/4/2;position:absolute;inset:0 var(--at);z-index:-1;${SHEET}}
${FOOT} ${PRINTED}{--on-foot:var(--print);margin:0 var(--at);padding:0 var(--in);${ON_PAPER}}
${FOOT} .t1-foot-reach{grid-row:1;padding-block:2.25rem 1.25rem}
${FOOT} .t1-foot-cols{grid-row:2;columns:auto;display:grid;grid-template-columns:fit-content(7.5rem) minmax(0,1fr);gap:.25rem 1.25rem;padding-bottom:1.75rem}
${FOOT} .t1-foot-cols>nav{grid-column:1/-1;display:grid;grid-template-columns:subgrid;padding:0}
${FOOT} .t1-foot-cols h2{margin:0;padding-block:.625rem;font-size:1em;line-height:1.5rem}
${FOOT} .t1-foot-cols ul{display:flex;flex-wrap:wrap;gap:0 1.25rem}
${FOOT} .t1-foot-cols a{min-width:0}
${FOOT} .t1-foot-news{grid-row:3;padding-bottom:2rem}
${FOOT} .t1-foot-word{--fit-max:44vw;grid-row:4;padding:1.75rem 1rem 0;color:var(--bk-primary-display,var(--bk-primary));font-weight:900;line-height:${lead(1.2)}}
${FOOT} .t1-foot-word .fit>span>span{text-shadow:${sweptWide(0.0475)}}
${FOOT} .t1-foot-end{grid-row:5;padding-top:1.5rem}
@media (min-width:640px) and (max-width:1023px){
${FOOT}{--in:2.5rem;--at:max(1rem,calc(50vw - 19rem))}
${FOOT} .t1-foot-word{--fit-max:30vw}
${FOOT} :is(.t1-foot-word,.t1-foot-end){padding-inline:var(--at)}
}
@media (min-width:1024px){
${FOOT}{--in:clamp(1.75rem,2.6vw,3.25rem);--at:0px;grid-template-columns:minmax(0,1fr) clamp(25rem,36vw,46rem);grid-template-rows:auto auto auto 1fr auto;column-gap:clamp(2rem,3vw,4rem);padding:clamp(3rem,8svh,6rem) clamp(2rem,3vw,4rem) 0;${drape("d", "24%", GROUND)}}
${FOOT}::before{grid-column:2/3}
${FOOT} ${PRINTED}{grid-column:2;font-size:clamp(1rem,1.15vw,1.5rem)}
${FOOT} .t1-foot-reach{padding-block:clamp(2.75rem,3.4vw,4rem) 1.75rem}
${FOOT} .t1-foot-cols{grid-template-columns:fit-content(9em) minmax(0,1fr);gap:.5rem 1.5rem;padding-bottom:clamp(2rem,2.6vw,3.25rem)}
${FOOT} .t1-foot-word{--fit-max:min(25vw,54svh);grid-area:1/1/5/2;align-self:end;padding:0}
${FOOT} .t1-foot-end{grid-column:1/-1;padding:2rem 0}
}
`;
