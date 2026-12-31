// The Lapis look's empty cart. The lens looks for the shopper's pieces and
// finds bare velvet: what the page has to say lies under its glass. A few of
// the shop's pieces lie under it, or beside it on a computer, each in a sunk
// place of its own.

import { on, READS_RTL, ROOT } from "../order-parts";
import { underLens } from "./lens.css";
import { STRIP, STRIP_HIGH } from "./table";

const EMPTY = on("empty");
const FEW = `${EMPTY} [data-empty-pieces]`;
const BESIDE = `${EMPTY}>div:has(>[data-empty-pieces])`;
const ALONE = `${EMPTY}>div:not(:has(>[data-empty-pieces]))`;
const WORD = `${EMPTY}>div:nth-child(n):nth-child(n)>h1`;
const GO = `${EMPTY}>div:nth-child(n)>.bg-bk-primary`;
const WELL = `${FEW}>.t1l-well`;
/** A piece without a neighbour lies across the row, its words beside it. */
const ACROSS = `${WELL}:last-child:nth-child(odd)`;

/** The kit runs the lines of a phone's title together; under the glass each is
 *  measured again. */
const LENS = `
${EMPTY}{overflow-x:clip}
${underLens(WORD)}
${WORD} .fit::after{content:attr(data-fit)}
${WORD} .fit>span{display:block;container-type:inline-size}
${WORD} .fit>span>span{display:block;inline-size:var(--fit-a)}
`;

const PIECES = `
${FEW}{--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);gap:var(--rib);padding:0 var(--rib) var(--rib)}
${WELL}{grid-column:auto}
${ACROSS}{grid-column:1/-1;flex-direction:row}
${ACROSS}>.t1l-well-photo{flex:0 0 58%}
${ACROSS}>.t1l-well-words{flex:1;align-self:end}
`;

/** `--row` is what two pieces with their words are high: as much of the first
 *  screen is theirs. The handle leaves the screen in the `--gap` above them. */
const PHONE = `
@media (max-width:1023px){
${EMPTY}{--gap:4.25rem;--row:calc(50vw + 7.5rem);--R:clamp(22vw,(var(--h) - ${STRIP_HIGH} - var(--row) - var(--gap) - .25rem) / 2,42vw)}
${WORD}{margin:.25rem auto var(--gap);translate:calc(var(--in) * (50vw - min(50vw,max(var(--R) + .75rem,var(--R) * .8 + var(--gap) - 1.25rem))))}
${ALONE}{--R:min(43vw,(var(--h) - ${STRIP_HIGH}) * .34)}
${ALONE}:nth-child(n):nth-child(n)>h1{margin-top:calc(var(--h) * .08)}
${GO}{position:sticky;bottom:var(--foot);z-index:20;width:auto;margin:auto .75rem var(--foot)}
${BESIDE}>.bg-bk-primary{margin-top:.5rem}
${EMPTY}>div::after{content:"";order:1;position:sticky;bottom:0;z-index:19;height:${STRIP_HIGH};margin-top:calc(${STRIP_HIGH} * -1);${STRIP}}
}
@media (max-width:639px) and (max-height:45rem){
${EMPTY}{--gap:2.75rem;--row:calc(43vw + 7.5rem)}
${WELL}:nth-child(n)>.t1l-well-photo{aspect-ratio:7/6}
}
@media (max-width:339px) and (max-height:45rem){${EMPTY}{--row:calc(43vw + 8.75rem)}}
@media (min-width:640px) and (max-width:1023px){
${EMPTY}{--rib:.75rem;--row:calc(42vw + 9rem)}
${WELL} .t1l-well-words:nth-child(n){padding:.75rem 1.25rem 1rem}
${WELL} .t1l-well-name{font-size:1.1875rem}
${WELL} .t1l-well-made{font-size:1rem}
${WELL} .t1l-well-price{font-size:1.5rem}
}
`;

/** The handle points out of the page, away from the pieces, and the way to all
 *  of them is as wide as the glass. `--from` is where the lens lies: a little
 *  above the middle, for its handle. The room below it keeps it off that way
 *  when the page's end comes up. */
const COMPUTER = `
@media (min-width:1024px){
${EMPTY}{--o-panel-w:40vw;--R:min(var(--o-panel-w) * .43,(var(--h) - var(--bar) - 5.5rem) / 2);--from:calc((var(--h) - var(--bar) - var(--R) * 2) * .45)}
${WORD}{position:sticky;top:calc(var(--o-top) + var(--from));align-self:start;justify-self:center;margin:var(--from) 0 0}
${BESIDE}:nth-child(n):nth-child(n)>h1{margin-bottom:calc(var(--h) - var(--from) - var(--R) * 2)}
${GO}{position:sticky;bottom:var(--foot);z-index:20;align-self:end;justify-self:center;width:calc(var(--R) * 2);margin:0 0 var(--foot)}
${ALONE}{--R:min(20vw,(var(--h) - var(--bar)) * .36);align-items:center}
${ALONE}>:is(h1,a):nth-child(n):nth-child(n):nth-child(n){align-self:center}
${ALONE}>h1{--from:calc((var(--h) - var(--pill) - var(--R) * 2.45) * .42)}
${ALONE}>.bg-bk-primary:nth-child(n){margin-top:calc(var(--R) * .45)}
${FEW}{padding:.5rem 0 var(--rib);padding-inline-end:var(--rib);grid-auto-rows:minmax(calc((var(--h) - .5rem - var(--rib) * 2) / 2),auto)}
${FEW}[data-empty-pieces]:nth-child(n){grid-template-columns:repeat(2,minmax(0,1fr))}
${WELL}>.t1l-well-photo{aspect-ratio:auto;min-height:9rem}
${ACROSS} .t1l-well-name{font-size:clamp(1.25rem,1.9vw,2.5rem);font-weight:600}
${ACROSS} .t1l-well-made{font-size:clamp(1rem,1.2vw,1.375rem)}
${ACROSS} .t1l-well-price{font-size:clamp(1.5rem,2.4vw,3rem)}
}
`;

/** It looks at one side of the cloth, then at the other, and stays; then the
 *  places with the shop's pieces open under it. */
const MOVES = `${ROOT}:not([data-bk-motion=reduce])`;
/** Quick at first, or the page would stand empty before the lens is seen. */
const COMES = "animation-timing-function:cubic-bezier(.2,.7,.3,1)";
const MOTION = `
${EMPTY}{--in:1}
${EMPTY}${READS_RTL}{--in:-1}
@media (min-width:1024px){${EMPTY}{--in:-1}${EMPTY}${READS_RTL}{--in:1}}
@media (prefers-reduced-motion:no-preference){
${WORD}{animation:t1l-seek 1.3s ease-in-out backwards}
${WORD} .fit:nth-child(n)>span{animation:t1l-sought 1.3s ease-in-out backwards}
${WELL.replace(ROOT, MOVES)}{animation:t1l-lay .5s cubic-bezier(.2,.8,.2,1) backwards}
${[1, 2, 3, 4].map((n) => `${WELL.replace(ROOT, MOVES)}:nth-child(${n}){animation-delay:${700 + n * 90}ms}`).join("")}
}
@keyframes t1l-seek{from{transform:translate(calc(var(--in)*var(--R)*2.6),calc(var(--R)*.3));${COMES}}55%{transform:translate(calc(var(--in)*var(--R)*-.45),calc(var(--R)*-.05))}}
@keyframes t1l-sought{from{transform:translate(calc(var(--in)*var(--R)*-3.9),calc(var(--R)*-.45));${COMES}}55%{transform:translate(calc(var(--in)*var(--R)*.675),calc(var(--R)*.075))}}
`;

export const EMPTY_CSS = `${LENS}${PIECES}${PHONE}${COMPUTER}${MOTION}`;
