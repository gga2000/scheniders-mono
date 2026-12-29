// The quiet pages in flat colour that touches flat colour: the questions are
// bands in the two pinks, edge to edge, and a policy stands on the paler one.
// On a computer they are the far side of the page, from the header down to
// the footer.

import { ASKED, HEAD, LIST, PAGES_CSS, PHOTO, QUIET, ROW, SHEET, WRITTEN } from "../pages.css";
import { ON_TOMATO, TOMATO, TOMATO_WORDS } from "./colours";

export const OUTFIT_PAGES = `${PAGES_CSS}
${QUIET}{--q-title:${TOMATO_WORDS};--q-line:1.2;--q-go:${TOMATO};--q-on-go:${ON_TOMATO};--q-pale:color-mix(in srgb,var(--bk-surface-alt) 48%,var(--t1o-white,#fff))}
${ASKED},${WRITTEN}{--q-end:0px}
${ASKED}:not([data-contact-first])>[data-action-row]{padding-block-end:3rem}
${ROW}{background:var(--q-pale)}
${ROW}:nth-child(even){background:var(--bk-surface-alt)}
${SHEET}{background:var(--q-pale)!important}
@media (min-width:1024px){
${QUIET}{padding-block:0;padding-inline-end:0}
${HEAD}{padding-block-start:1.5rem}
${WRITTEN}>div{min-height:inherit}
${LIST},${SHEET}{align-self:stretch;margin-top:0}
${LIST}{background:var(--bk-surface-alt)}
${ROW}{--in-row:clamp(1.5rem,3vw,3.5rem)}
}
`;
