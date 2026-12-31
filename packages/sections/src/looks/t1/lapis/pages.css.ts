// The quiet pages on velvet: every question in a sunk place of its own, as
// the pieces are, a policy on the jeweller's paper, and the shop's photo set
// into the cloth.

import { LIST, PAGES_CSS, PHOTO, QUIET, ROW, SHEET as POLICY, TITLE, WRITTEN } from "../pages.css";
import { ON_PAPER, PAPER, SHEET } from "./paper";
import { cloth, SHADE, swept, WALL, WELL } from "./velvet";

/** The white paper of a policy needs a cloth a shade darker in a light shop. */
const GROUND = { ground: "var(--cloth,var(--bk-surface))", top: "var(--bk-surface)" };

export const LAPIS_PAGES = `${PAGES_CSS}
${QUIET}{${SHADE};${PAPER};--q-title:var(--bk-primary-display,var(--bk-primary));--q-line:1.28;--q-go:var(--bk-primary);--q-on-go:var(--bk-on-primary);--q-r:var(--bk-radius-input);--rib:.5rem;--deep:.3125rem;${cloth("m", "72svh", { ...GROUND, start: "3.5rem" })}}
[data-bk-scheme=light]${WRITTEN}{--cloth:color-mix(in srgb,var(--bk-ink) 11%,var(--bk-surface))}
${TITLE}{text-shadow:${swept(".0125em")}}
${LIST}{display:grid;gap:var(--rib);margin-inline:var(--rib)}
${ROW}{position:relative;isolation:isolate;overflow:hidden;${WELL}}
${ROW}::after{${WALL}}
${ROW}>summary>span:last-child{color:var(--bk-primary-text,var(--bk-primary))}
${POLICY}{${ON_PAPER}}
${POLICY}::before{content:"";position:absolute;inset:0;z-index:-1;${SHEET}}
${PHOTO}{margin-inline:var(--rib);${WELL};border-radius:min(var(--bk-radius-input,0px),.625rem)!important}
${PHOTO}::after{${WALL}}
@media (max-width:1023px){${POLICY}{margin-inline:var(--rib);padding-inline:1.25rem}}
@media (min-width:640px) and (max-width:1023px){
${QUIET}:has(article){--pad:max(1rem,calc(50vw - 19rem))}
${POLICY}{margin-inline:var(--pad);padding-inline:2.5rem}
}
@media (min-width:1024px){
${QUIET}{--rib:clamp(.625rem,.9vw,1.25rem);--deep:clamp(.375rem,.5vw,.75rem);${cloth("d", "100svh", { ...GROUND, start: "4rem" })}}
${LIST}{margin-inline:0}
${PHOTO}{margin:var(--rib) 0 var(--rib)}
}
`;
