// The quiet pages on velvet: every question in a sunk place of its own, as
// the pieces are, a policy on the jeweller's paper, and the shop's photo set
// into the cloth.

import { LIST, PAGES_CSS, PHOTO, QUIET, ROW, SHEET as POLICY, TITLE } from "../pages.css";
import { ON_PAPER, PAPER, SHEET } from "./paper";
import { cloth, SHADE, swept, WALL, WELL } from "./velvet";

export const LAPIS_PAGES = `${PAGES_CSS}
${QUIET}{${SHADE};${PAPER};--q-title:var(--bk-primary-display,var(--bk-primary));--q-line:1.28;--q-go:var(--bk-primary);--q-on-go:var(--bk-on-primary);--q-r:var(--bk-radius-input);--rib:.5rem;--deep:.3125rem;${cloth("m", "72svh", { start: "3.5rem" })}}
${TITLE}{text-shadow:${swept(".0125em")}}
${LIST}{display:grid;gap:var(--rib);margin-inline:var(--rib)}
${ROW}{position:relative;isolation:isolate;overflow:hidden;${WELL}}
${ROW}::after{${WALL}}
${ROW}>summary>span:last-child{color:var(--bk-primary-text,var(--bk-primary))}
${POLICY}{margin-inline:.75rem;${ON_PAPER}}
${POLICY}::before{content:"";position:absolute;inset:0;z-index:-1;${SHEET}}
${PHOTO}{margin-inline:var(--rib);${WELL};border-radius:min(var(--bk-radius-input,0px),.625rem)!important}
${PHOTO}::after{${WALL}}
@media (min-width:1024px){
${QUIET}{--rib:clamp(.625rem,.9vw,1.25rem);--deep:clamp(.375rem,.5vw,.75rem);${cloth("d", "100svh", { start: "4rem" })}}
${LIST},${POLICY}{margin-inline:0}
${PHOTO}{margin:var(--rib) 0 var(--rib)}
}
`;
