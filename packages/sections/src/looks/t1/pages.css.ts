// The quiet pages in a look's clothes: the questions, how to reach the shop,
// who it is, and its policies. One layout, painted by each look: the title as
// large as a department's, the words in the page's full ink, and on a computer
// the title beside what it leads, not a narrow strip down the middle. A look
// names its title (`--q-title`, `--q-weight`, `--q-line`) and its button
// (`--q-go`, `--q-on-go`, `--q-r`), may say how much room is left before the
// footer (`--q-end`), and draws its material on the parts below.

import { lead } from "./title-face";

const ROOT = "[data-store-root]";

/** The questions that lead a page of their own. On another page the list is
 *  one part among many, and keeps its small shape. */
export const ASKED = `${ROOT} [data-section-type=faq_contact_split]:has(h1)>section`;
/** The shop's own story. */
export const TOLD = `${ROOT} [data-section-type=brand_story]>section:has(>[data-brand-story=plain])`;
/** A policy. */
export const WRITTEN = `${ROOT} [data-section-type=policy_content]>section`;
export const QUIET = `:is(${ASKED},${TOLD},${WRITTEN})`;

/** Where the title stands, with the line under it or the small one above. */
export const HEAD = `:is(${ASKED}>div:first-child,${TOLD}>div>div:first-child,${WRITTEN}>div>div:first-child)`;
export const TITLE = `${HEAD}>:is(h1,h2)`;
export const LIST = `${ASKED}>div:nth-child(2)`;
/** One question, with its answer. */
export const ROW = `${LIST}>details`;
/** What a policy is printed on. */
export const SHEET = `${WRITTEN} article`;
export const PHOTO = `${TOLD}>div>div:nth-child(2)`;

const REACH = `${ASKED}>[data-action-row]`;
const WORDS = `${TOLD}>div>div:first-child>[data-i18n-field=paragraphs_i18n]`;
const GO = `:is(${REACH},${TOLD}>div>div:first-child)>a`;
/** A story with no photo beside it. */
const ALONE = `${TOLD}>div:not(:has(>:nth-child(2)))`;

export const PAGES_CSS = `
${QUIET}{--pad:1rem;--q-size:clamp(2.5rem,12.4vw,3.75rem);max-width:none;margin:0;padding:.75rem 0 var(--q-end,3rem);color:var(--bk-ink)}
${QUIET}:has(.items-end.text-right){direction:rtl}
${HEAD}{align-items:stretch;gap:.5rem;margin:0;padding:0 var(--pad)}
${HEAD}>span{align-self:flex-start;padding:0;background:none!important;font-size:1rem;line-height:1.5}
${TITLE}{color:var(--q-title)!important;font-size:calc(var(--q-size)*var(--t1-snug,1));font-weight:var(--q-weight,900);line-height:${lead("var(--q-line,1.25)")};text-wrap:balance;overflow-wrap:break-word}
${ASKED}{display:flex;flex-direction:column}
${ASKED}>div:first-child>p{max-width:36rem;color:inherit;font-size:1.0625rem;line-height:1.65}
${LIST}{margin-top:1.5rem;border:0}
${ROW}{border:0}
${ROW}>summary{flex-direction:row;gap:1rem;min-height:4rem;padding:.875rem var(--in-row,1rem)}
${ROW}>summary>span:first-child{font-size:1.125rem;line-height:1.55}
${ROW}>summary>span:last-child{font-size:1.75rem}
${ROW}>summary:focus-visible{outline:3px solid currentColor;outline-offset:-4px}
${ROW}>p{padding:0 var(--in-row,1rem) 1.25rem;color:inherit;font-size:1.0625rem;line-height:1.75}
${REACH}{display:grid;gap:1.125rem;margin:2rem var(--pad) 0;padding:0;border-radius:0;background:none}
${ASKED}[data-contact-first]>[data-action-row]{order:-1;margin-top:1.5rem}
${ASKED}[data-contact-first]>div:first-child{order:-2}
${REACH} p:first-child{font-family:var(--bk-font-display);font-size:1.5rem;font-weight:var(--q-weight,900);line-height:1.45}
${REACH} [data-said]{display:none}
${REACH} p+p{color:inherit;font-size:1.0625rem;line-height:1.65}
${GO}{display:flex;flex-direction:row;align-items:center;justify-content:center;gap:.625rem;min-height:3.5rem;padding-inline:1.5rem;border:0;border-radius:var(--q-r,0);background:var(--q-go);color:var(--q-on-go);font-family:var(--bk-font-body);font-size:1.125rem;font-weight:700}
${GO}>svg{color:inherit}
${GO}:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px}
${WRITTEN}>div{max-width:none;margin:0}
${SHEET}{position:relative;isolation:isolate;margin-top:1.5rem;padding:1.75rem var(--pad) 2.25rem;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important}
${SHEET} :is(p,ul){color:inherit;font-size:1.0625rem;line-height:1.8}
${SHEET} h2{color:inherit;font-size:1.375rem;line-height:1.45}
${SHEET} h2:not(:first-child){margin-top:1.875rem}
${SHEET} h2+*{margin-top:.375rem}
${SHEET} a{color:inherit!important}
${TOLD}>div{display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch;gap:0;max-width:none;margin:0}
${TOLD}>div>div:first-child{display:contents}
${TOLD}>div>div:first-child>*{grid-area:2/1;margin-inline:var(--pad)}
${TOLD}>div>div:first-child>p{grid-area:1/1;color:inherit;font-size:1rem}
${PHOTO}{grid-area:3/1;margin-top:1.25rem;border-radius:0!important}
${WORDS}{grid-area:4/1;margin-top:1.5rem}
${WORDS}>p{color:inherit;font-size:1.125rem;line-height:1.8}
${TOLD}>div>div:first-child>a{grid-area:5/1;margin-top:1.75rem}
@media (min-width:1024px){
${QUIET}{--pad:0px;--q-size:clamp(3.25rem,5.4vw,7.5rem);--q-gap:clamp(2rem,4.5vw,6rem);--q-tall:calc(100svh - var(--t1-promo,0px) - 4.5rem);min-height:var(--q-tall);padding:1.5rem 2rem var(--q-end,4rem)}
:is(${ASKED},${WRITTEN}>div){display:grid;grid-template:auto minmax(0,1fr)/minmax(0,5fr) minmax(0,7fr);gap:0 var(--q-gap);align-items:start}
:is(${ASKED},${WRITTEN}>div)>div:first-child{grid-area:1/1}
${HEAD}{gap:1rem}
${ASKED}>div:first-child>p{font-size:1.25rem}
${LIST}{grid-area:1/2/3/3;margin-top:.75rem}
${ROW}>summary{min-height:5rem;padding-block:1.25rem}
${ROW}>summary>span:first-child{font-size:clamp(1.25rem,1.5vw,2rem)}
${ROW}>summary>span:last-child{font-size:2rem}
${ROW}>p{max-width:46rem;padding-bottom:1.75rem;font-size:clamp(1.125rem,1.2vw,1.5rem);line-height:1.8}
${REACH}{grid-area:2/1;justify-items:start;margin:2.5rem 0 0}
${REACH} p:first-child{font-size:1.75rem}
${GO}{min-height:4rem;padding-inline:2rem;font-size:clamp(1.125rem,1.3vw,1.625rem)}
${WRITTEN}>div>div:first-child{position:sticky;top:6rem}
${SHEET}{grid-area:1/2/3/3;margin-top:.75rem;padding:2.5rem clamp(2rem,4vw,5rem) 3.5rem}
${SHEET}>div{max-width:46rem}
${SHEET} :is(p,ul){font-size:clamp(1.125rem,1.2vw,1.5rem)}
${SHEET} h2{font-size:clamp(1.5rem,1.9vw,2.5rem)}
${TOLD}{padding-block:0}
${TOLD}>div{grid-template-columns:repeat(2,minmax(0,1fr));gap:0 var(--q-gap);min-height:inherit}
${TOLD}>div>div:first-child{display:flex;align-items:flex-start;justify-content:center;gap:0;padding-block:2.5rem}
${TOLD}>div>div:first-child>*{margin-inline:0}
${WORDS}>p{max-width:38rem;font-size:clamp(1.1875rem,1.4vw,1.75rem)}
${TOLD}>div>div:first-child>a{margin-top:2.25rem}
${PHOTO}{grid-area:1/2;aspect-ratio:auto;margin:0}
${ALONE}{grid-template-columns:minmax(0,1fr)}
}
@media (prefers-reduced-motion:no-preference){
${ROOT}:not([data-bk-motion=reduce]) ${ROW.slice(ROOT.length + 1)}[open]>p{animation:t1-told .32s cubic-bezier(.2,.8,.2,1)}
}
@keyframes t1-told{from{opacity:0;translate:0 -.5rem}}
`;
