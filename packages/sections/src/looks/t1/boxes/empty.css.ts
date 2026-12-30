// The boxes look's empty cart: a shoe box that stands open, with only its
// paper in it, and what the page has to say printed on its label. A few of the
// shop's pieces stand with it on the shelf, each on a box of its own.

import { on, page } from "../order-parts";
import { card, NEST, OPEN, OPEN_TALL, PAPER, PLANK, ROOM_NARROW, ROOM_WIDE, wall } from "./cardboard";

const EMPTY = on("empty");
const FEW = `${EMPTY} [data-empty-pieces]`;
const BESIDE = `${EMPTY}>div:has(>[data-empty-pieces])`;
const ALONE = `${EMPTY}>div:not(:has(>[data-empty-pieces]))`;
const FRONT = `:is(${BESIDE},${ALONE})>h1`;

/** `--w` is how wide the box is, `--mouth` how much of that its opening is
 *  tall. The title is its front, so the opening is drawn over the title. */
const BOX = `
${EMPTY}{background:none}
:is(${BESIDE},${ALONE}){--mouth:${OPEN_TALL};--plank:.625rem;position:relative;isolation:isolate}
${FRONT}{--face:var(--bk-accent);position:relative;isolation:isolate;flex:none;width:var(--w);margin:calc(var(--w) * var(--mouth)) auto 0;padding:1.625rem 1.5rem 1.375rem;text-align:center;${card("front")};border-radius:0 0 3px 3px;box-shadow:inset 0 2px 0 rgb(255 255 255/.35)}
${FRONT}::before{content:"";position:absolute;z-index:-1;inset:auto 0 calc(100% - .5px);height:calc(var(--w) * var(--mouth));background:${NEST},${OPEN}}
${FRONT}::after{content:"";position:absolute;z-index:-1;inset:1rem .75rem .75rem;${PAPER}}
`;

/** With nothing beside it the box is as large as the screen lets it be. */
const LONE = `
${ALONE}{--w:min(100vw - var(--gap) * 2,110svh);justify-content:flex-end;margin-top:-3.5rem;padding-top:3.5rem;${wall("m", "50% 100%")}}
${ALONE}>h1{margin-bottom:1.5rem}
${ALONE}>h1 .fit{--fit-max:calc((var(--h) - var(--bar) - var(--w) * var(--mouth) - 5.5rem) / (var(--stack) * var(--line) + .22))}
${ALONE}>h1 .fit:first-child>span>span{padding-top:.2em}
@media (min-width:1024px){
${ALONE}{--mouth:.3;margin-top:-4.5rem;padding-top:4.5rem;${wall("d", "50% 100%")}}
}
`;

const SHELF = `
${FEW}{--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);position:relative}
@media (max-width:1023px){
${page("empty")}>main{display:block;margin-top:-3.5rem;padding-top:3.5rem;${ROOM_NARROW}}
${BESIDE}{--w:min(100vw - var(--gap) * 2,36rem)}
${BESIDE}>h1{margin-top:calc(var(--w) * var(--mouth) + .75rem);padding:1.5rem 1.25rem 1.125rem;line-height:1.24}
${BESIDE}>h1>span{font-size:min(4.75rem,(var(--w) - 5rem) / (var(--longest,8) * .5 * var(--bk-display-wide,1.15)))}
${FEW}::before{${PLANK};inset:0 0 auto}
}
@media (min-width:1024px){
${page("empty")}{--o-panel-w:clamp(25rem,35vw,44rem)}
${BESIDE}{--w:calc(var(--o-panel-w) - var(--gap) * 2);--tall:calc(var(--h) - 13.5rem);--o-panel:transparent;margin-top:-4.5rem;padding-top:4.5rem;${ROOM_WIDE}}
${BESIDE}::before{${PLANK};grid-area:1/1;align-self:end;position:sticky;inset:auto auto 0}
${BESIDE}>h1{align-self:end;position:sticky;inset:auto auto var(--plank);margin:calc(var(--w) * var(--mouth)) var(--gap) var(--plank);padding:2rem 1.75rem calc(var(--bar) + 2rem)}
${BESIDE}>.bg-bk-primary{bottom:calc(var(--plank) + .75rem);width:auto;margin:0 calc(var(--gap) + .75rem) calc(var(--plank) + .75rem);padding-inline-start:1.25rem}
${FEW} .t1b-card{padding-inline:max(.75rem,4.5%,(100% - var(--tall) * 1.02) / 2)}
}
`;

export const EMPTY_CSS = `${BOX}${LONE}${SHELF}`;
