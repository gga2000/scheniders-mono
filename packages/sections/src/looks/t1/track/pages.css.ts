// The quiet pages on the pitch. Every question is a box painted on it, as the
// fields of the order form are: white lines from edge to edge, and the one
// being read is white and has the ball. A policy is one such field with a line
// between its parts. On a computer the field is the far side of the page, from
// the header down to the footer.

import { ASKED, HEAD, LIST, PAGES_CSS, QUIET, ROW, SHEET, WRITTEN } from "../pages.css";
import { BALL, FINE, SHADE, shade, TILE, TURNS } from "./pitch";
import { lead, snug } from "../title-face";

const ROOT = "[data-store-root]";
const RTL = ":has(.items-end.text-right)";
const DARK = `${ROOT}[data-bk-scheme=dark] ${QUIET.replaceAll(`${ROOT} `, "")}`;

/** At the end of a question: what opens it, and the ball while it is open. The
 *  ball waits outside the box, at the page's edge. */
const MARK = `${ROW}>summary>span:last-child`;
const OPENED = `${ROW}[open]>summary>span:last-child`;
const LIVE = `${ROOT}:not([data-bk-motion=reduce]) ${MARK.slice(ROOT.length + 1)}`;
const ROLLS = ".55s cubic-bezier(.3,.8,.35,1)";

/** On a computer the boxes share the height of the screen and leave room for
 *  one answer, so that a page with four questions is as full as one with seven. */
const COUNTED = [1, 2, 3, 4, 5, 6, 7].map((n) => `${LIST}:has(>:nth-child(${n}):last-child){--n:${n}}`).join("\n");

/** The one way to the shop on the page that is there for it. */
const REACH = `${ASKED}>[data-action-row]`;

/** On the contact page the ball lands on the button: it is in the shop's court.
 *  When a question opens it leaves, because it rolls in there. */
const CONTACT = `${ASKED}[data-contact-first]`;
const CALL = `${CONTACT}>[data-action-row]>a`;
const ON_IT = `${CALL}::after`;
const MOVES = `${ROOT}:not([data-bk-motion=reduce]) ${CALL.slice(ROOT.length + 1)}`;
const LANDS = "t1k-in-court .95s both";

export const TRACK_PAGES = `${PAGES_CSS}
${TURNS}
${QUIET}{${SHADE};--way:1;--rule:.3rem;--end:.625rem;--field:${TILE} 30% 60%/${FINE} var(--bk-surface-alt);--q-title:var(--bk-ink);--q-line:${lead(1.14)};--q-go:var(--bk-primary);--q-on-go:var(--bk-on-primary)}
${QUIET}${RTL}{--way:-1}
${DARK}{--q-title:var(--bk-primary-display)}
${ASKED},${WRITTEN}{--q-end:0px}
${ASKED}:not([data-contact-first])>[data-action-row]{padding-block-end:3rem}
${LIST}{--ball:2.875rem;margin-top:1.75rem;padding-block:var(--rule);overflow:clip}
${ROW}{background:var(--field);background-blend-mode:hard-light;box-shadow:0 0 0 var(--rule) var(--bk-chalk)}
${ROW}+details{margin-top:var(--rule)}
${ROW}[open]{background:var(--bk-cloth);color:var(--bk-words-on-cloth)}
${ROW}>summary{min-height:4.5rem;padding-block:.75rem;padding-inline-end:var(--end);color:inherit}
${ROW}>summary>span:first-child{font-size:1.3125rem;font-weight:800;line-height:1.4;word-spacing:.08em}
${MARK}{position:relative;display:grid;place-items:center;flex:none;width:var(--ball);height:var(--ball);color:inherit}
${OPENED}:nth-child(n){transform:none;color:transparent}
${MARK}::before,${MARK}::after{content:"";position:absolute;inset:0;border-radius:50%;translate:calc(var(--way)*(120% + var(--end)))}
${MARK}::before{background:${shade(38)}}
${MARK}::after{${BALL};--t1k-frame:calc(var(--way)*6)}
${OPENED}::before{translate:16% 20%}
${OPENED}::after{translate:0 0;--t1k-frame:0}
${CONTACT}>[data-action-row]{--ball:4.25rem}
${CONTACT}>[data-action-row]>div{display:grid;align-content:end;min-height:calc(var(--ball) - .25rem);padding-inline-end:calc(var(--ball) + 1.75rem)}
${CALL}{position:relative}
${ON_IT}{content:"";position:absolute;bottom:100%;inset-inline-end:1.25rem;width:var(--ball);height:var(--ball);border-radius:50%;${BALL};filter:drop-shadow(.45rem .5rem 0 ${shade(38)});pointer-events:none}
${CONTACT}:has(details[open])>[data-action-row]>a::after{transform:translateY(-34rem)}
:is(${REACH},${QUIET}>div>div:first-child)>a{min-height:4.25rem;font-family:var(--bk-font-display);font-size:${snug("1.5rem", "1.125rem")};font-weight:900;word-spacing:.12em}
${SHEET}{padding-block:1.75rem 2.25rem;background:var(--field)!important;background-blend-mode:hard-light!important;border-block:var(--rule) solid var(--bk-chalk)!important}
${SHEET} h2{font-size:1.5rem;font-weight:800;word-spacing:.08em}
${SHEET} h2:not(:first-child){margin:1.75rem calc(var(--pad)*-1) 0;padding:1.375rem var(--pad) 0;border-top:var(--rule) solid var(--bk-chalk)}
@media (min-width:1024px){
${QUIET}{--rule:.4rem;--paint:.8rem;--end:clamp(1.25rem,2vw,2.5rem);padding-block:0;padding-inline-end:0}
${HEAD}{padding-block-start:1.5rem}
${WRITTEN}>div{min-height:inherit}
${LIST},${SHEET}{align-self:start;margin-top:0;border-inline-start:var(--paint) solid var(--bk-chalk)!important}
${LIST}{--n:8;--ball:clamp(3.5rem,4.2vw,5.5rem);padding-block:0 var(--rule)}
${COUNTED}
${ROW}{--in-row:clamp(1.5rem,3vw,3.5rem)}
${ROW}>summary{min-height:clamp(5.5rem,(var(--q-tall) - 12rem)/var(--n),10rem)}
${ROW}>summary>span:first-child{font-size:clamp(1.5rem,2vw,2.75rem)}
${REACH}>a{padding-inline:2.5rem}
${CONTACT}>[data-action-row]{--ball:6rem;justify-items:stretch;width:min(100%,32rem)}
:is(${REACH},${QUIET}>div>div:first-child)>a{min-height:4.75rem;font-size:${snug("clamp(1.625rem,1.9vw,2.25rem)", "1.25rem")}}
${SHEET}{--in-row:clamp(2rem,4vw,5rem);border-block-width:0 var(--rule)!important;padding:2.5rem var(--in-row) 3.5rem}
${SHEET}>div{max-width:none}
${SHEET} :is(p,ul){max-width:46rem}
${SHEET} h2{font-size:clamp(1.625rem,2.1vw,2.75rem)}
${SHEET} h2:not(:first-child){margin:2.25rem calc(var(--in-row)*-1) 0;padding:1.875rem var(--in-row) 0}
}
@media (prefers-reduced-motion:no-preference){
${LIVE}{transition:color .15s}
${LIVE}::before{transition:translate ${ROLLS}}
${LIVE}::after{transition:translate ${ROLLS},--t1k-frame ${ROLLS}}
${MOVES}::after{animation:${LANDS};transition:transform .4s cubic-bezier(.5,0,.9,.6)}
${MOVES}:focus-visible::after{animation:${LANDS},t1k-hop .55s}
}
@media (prefers-reduced-motion:no-preference) and (hover:hover){
${MOVES}:hover::after{animation:${LANDS},t1k-hop .55s}
}
@keyframes t1k-in-court{0%{translate:0 -34rem;--t1k-frame:-9;animation-timing-function:cubic-bezier(.5,0,1,.75)}44%{translate:0 0;animation-timing-function:cubic-bezier(0,.55,.5,1)}62%{translate:0 -2.6rem;animation-timing-function:cubic-bezier(.5,0,1,.6)}79%{translate:0 0;animation-timing-function:cubic-bezier(0,.5,.5,1)}89%{translate:0 -.55rem;animation-timing-function:cubic-bezier(.5,0,1,.6)}to{translate:0 0;--t1k-frame:0}}
@keyframes t1k-hop{0%,to{transform:none;animation-timing-function:cubic-bezier(0,.55,.5,1)}44%{transform:translateY(-1.35rem);animation-timing-function:cubic-bezier(.5,0,1,.6)}78%{transform:none;animation-timing-function:cubic-bezier(0,.5,.5,1)}88%{transform:translateY(-.3rem)}}
`;
