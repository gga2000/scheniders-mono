// The boxes look's tracker. The order's parcel lies at the foot of the screen,
// and every step it has behind it is one more box on top of it: on a phone a
// pile, on a computer stairs. They lead up to the large box that says where the
// order is now. Its number is printed on the parcel's lid; before a search the
// lid asks for the phone number, and the label is where it is written.

import { HIDE, on, READS_RTL } from "../order-parts";
import { ROOM_WIDE } from "./cardboard";
import { boxUnder, news, ON_FRONT, OVER, RULED } from "./order-box";

const TRACK = on("track");
const BODY = `${TRACK}>div`;
const ASKING = `${BODY}:has(>form)`;
const FOUND = `${BODY}:not(:has(>form))`;
const STAGE = `${BODY}>[data-order-stage]`;
const WORD = `${STAGE}>h1`;
const STEPS = `${BODY}>[data-track-steps]`;
const DONE = `${STEPS}>[data-reached]:not([aria-current])`;

const FORM = `${BODY}>form`;
const QUESTION = `${FORM}>p`;
const FIELD = `${FORM}>label.block`;
const ADD = `${FORM}>[data-track-add]`;
const ALONE = `${FORM}>[data-track-alone]`;

/** One order goes by its number, or by its day; several are there to pick from. */
const NUMBER = `${BODY}>[data-order-number]`;
const ORDERS = `${STAGE}+[data-track-orders]`;
const SAYS = `${BODY}>[data-track-says]`;
const ROAD = `${BODY}>[data-road-notice]`;
const LIVE = `${BODY}>[data-tracker-live]`;
const FOR = `${BODY}>[data-track-for]`;
const BAR = `${TRACK} [data-track-bar]`;

const PILE = `
${TRACK}{--tint:color-mix(in srgb,var(--bk-surface) 42%,var(--bk-surface-alt));--write:1.5rem;--o-inset:var(--out)}
${STAGE}{justify-content:flex-end;height:auto;padding:var(--over) 0 0;container-type:size}
${STAGE}>[data-order-parcel]{display:none}
${boxUnder(WORD)}
${WORD}{--face:var(--bk-accent);--lid:1.75rem;--line:1.4;position:relative;isolation:isolate;flex:none;width:auto;padding:${ON_FRONT};text-align:center}
${WORD} .fit.fit>span>span{margin-block:0}
${ASKING}>[data-order-stage]>h1:lang(ar){font-weight:600}
${STEPS}{gap:0;margin:0;padding:0}
${STEPS}>:is([aria-current],li:not([data-reached])){${HIDE};min-height:0}
${boxUnder(DONE)}
${DONE}{--face:var(--bk-primary);position:relative;isolation:isolate;min-height:0;padding:${ON_FRONT};background:none;color:var(--bk-ink);font-weight:700}
${NUMBER}{display:contents}
${NUMBER}>:is(span,code,strong){grid-row:3;align-self:center;color:var(--say)}
${NUMBER}>span{grid-column:1;padding-inline-start:var(--pad);font-size:1rem;font-weight:600}
${NUMBER}>:is(code,strong){grid-column:2;justify-self:end;padding-inline:var(--pad);font-size:min(1.875rem,8vw);font-weight:800;line-height:1.2}
${NUMBER}>p{margin:.875rem var(--edge) 0;padding:.625rem var(--out);box-shadow:${OVER};font-size:1.0625rem;font-weight:700}
${ORDERS}{grid-row:3;display:flex;gap:.25rem;margin:0 var(--gap);padding:.375rem;background:none;color:var(--say)}
${ORDERS}>button{flex:1 0 9.5rem;align-content:center;gap:0;min-height:0;padding:.25rem .75rem}
${ORDERS}>button>:first-child{font-size:1rem;line-height:1.3}
${ORDERS}>[aria-pressed=true]{background:var(--bk-accent);color:var(--bk-ink-on-accent)}
${SAYS}{margin:var(--in) var(--edge) 0;padding:.75rem var(--out) 0}
${ROAD}{margin:.75rem var(--pad) 0;padding:.75rem;background:var(--tint)}
${LIVE}{margin:.875rem var(--edge) 0;padding:.625rem var(--out) 0;box-shadow:${OVER}}
${FOR}{margin:0 var(--pad)}
${FIELD}{border-radius:0;background:none;box-shadow:${RULED}}
:is(${FIELD},${ADD}):focus-within{background:var(--tint)}
${FIELD}:has([aria-invalid=true]){box-shadow:inset 0 -4px 0 var(--bk-danger)}
${FORM} input{font-size:var(--write)}
${ADD}{border-radius:0;background:none;padding:0 var(--out)}
`;

const PHONE = `
@media (max-width:1023px){
${BODY}{grid-template-rows:minmax(calc(var(--over) + var(--least)),1fr) auto var(--deep) repeat(5,auto) calc(var(--in) + .25rem) auto;min-height:calc(100svh - var(--t1-promo,0px) - var(--o-top) + var(--over) + 1.25rem)}
${BODY}::before{grid-area:3/1/-1/-1}
${BODY}::after{grid-area:4/1/-1/-1}
${BODY}:not(:has([data-track-bar]))::after{bottom:var(--in)}
${TRACK}{--least:13rem;--by:calc(var(--gap) + 1rem)}
${TRACK}:has([data-track-orders]){--deep:5rem}
${TRACK}:not(:has(form,[data-order-number],[data-track-orders])){--deep:2rem}
${WORD}{margin:0 var(--by)}
${WORD}>span{padding:.375rem .75rem 0}
${WORD} .fit.fit{--fit-max:min(6.5rem,(100cqh - var(--lid) - var(--in) * 2 - 2.5rem) / (1.4 * var(--stack)))}
${STEPS}{grid-row:2;display:flex;flex-direction:column-reverse;margin:0 var(--by)}
${DONE}{--lid:.8125rem;--in:.375rem;gap:.75rem;font-size:1rem;line-height:1.75rem}
${BODY}:has([data-track-steps]>:nth-child(3)[data-reached]:not([aria-current])){--least:12rem}
${STEPS}:has(>:nth-child(3)[data-reached]:not([aria-current]))>li{line-height:1.5rem}
${DONE}>:first-child{padding-inline-start:.75rem}
${DONE}>:last-child{padding-inline-end:.625rem}
${DONE}:nth-child(3n+1){translate:3px}
${DONE}:nth-child(3n+3){translate:-3px}
${news(QUESTION, "2.25rem", "100vw - 4.75rem")}
${QUESTION}{grid-row:3;text-wrap:balance}
${ALONE}{grid-row:4;margin:var(--in) var(--pad) 0}
${FIELD}{grid-row:5;margin:0 var(--edge)}
${QUESTION}+label.block{margin-top:var(--in)}
${FORM}>label.block+:is(label,button){grid-row:6;margin:0 var(--edge);box-shadow:none}
${SAYS}{grid-row:4}
${ROAD}{grid-row:5}
${NUMBER}>p{grid-row:6}
${LIVE}{grid-row:7}
${FOR}{grid-row:8}
}
@media (min-width:640px) and (max-width:1023px){
${TRACK}{--by:calc(50vw - 16rem);--belt:calc(var(--gap) - .5rem);--write:1.75rem}
${WORD}{--lid:2.25rem}
${WORD} .fit.fit{--fit-max:min(9rem,(100cqh - var(--over) - var(--lid) - var(--in) * 2 - 2.5rem) / (1.4 * var(--stack)))}
${DONE}{--lid:1rem;--in:.5rem;font-size:1.125rem;line-height:2rem}
${news(QUESTION, "3rem", "34rem")}
${BAR}{margin-inline:var(--belt)}
}
`;

const COMPUTER = `
@media (min-width:1024px){
${TRACK}{--in:.875rem;--out:1.25rem;--pad:calc(var(--in) + var(--out));--rim:.625rem;--floor:1.25rem;--h:calc(100svh - var(--t1-promo,0px) - var(--o-top));--deep:clamp(3.5rem,12svh - 2.25rem,6rem);--wide:min(100vw - 3rem,74rem);--last:clamp(20rem,30vw,27rem);--one:clamp(7.75rem,10vw,9.5rem);--by:.75rem;--write:clamp(1.5rem,2vw,2rem)}
${TRACK}:has(form){--last:clamp(17rem,25vw,21rem)}
${TRACK}:has(form a[data-side]){--last:clamp(24rem,30vw,25rem)}
${BODY}{--stairs:calc(var(--done) * (var(--one) + var(--by)));--blue:min(44rem,72svh,var(--wide) - 2.5rem - var(--stairs));--start:calc((var(--wide) - var(--blue) - var(--stairs)) / 2);grid-template-columns:minmax(0,1fr) repeat(2,minmax(0,calc((var(--wide) - var(--last)) / 2))) var(--last) minmax(0,1fr);min-height:calc(var(--h) + var(--over));padding-bottom:var(--floor);${ROOM_WIDE}}
:is(${ASKING},${FOUND}){grid-template-rows:minmax(calc(var(--over) + 14rem),1fr) 0 var(--deep) repeat(3,auto) auto}
${BODY}::before{grid-area:3/2/-1/5;inset:0 calc(var(--proud) * -1)}
${BODY}::after{grid-area:4/2/-1/5;inset:var(--in)}
${STAGE}{grid-area:1/2/2/5;align-self:stretch;position:relative;top:auto;margin:0}
${WORD}{--lid:clamp(1.75rem,4svh,2.5rem);width:var(--blue);margin:0;margin-inline-start:calc(var(--start) + var(--stairs))}
${WORD}>span{padding:.25rem 1rem 0}
${WORD} .fit.fit{--fit-max:min(10rem,(100cqh - var(--lid) - var(--in) * 2 - 3.5rem) / (1.4 * var(--stack)))}
${STEPS}{grid-area:1/2/2/5;align-self:stretch;display:flex;align-items:flex-end;gap:var(--by);margin:0;margin-inline-start:var(--start);padding-top:var(--over)}
${DONE}{--lid:1.25rem;--in:.5rem;flex:none;flex-direction:column-reverse;align-items:flex-start;width:var(--one);height:max(26%,7.75rem);font-size:clamp(.9375rem,1.2vw,1.0625rem);line-height:1.3}
${DONE}:nth-child(2){height:max(35%,9.25rem)}
${DONE}:nth-child(3){height:max(44%,10.75rem)}
${DONE}:nth-child(4){height:max(53%,12.25rem)}
${DONE}>*{padding:.25rem .5rem}
${DONE} .material-symbols-outlined{padding:.25rem .375rem;font-size:clamp(1.5rem,4svh,2.25rem)}
}
@media (min-width:1024px){
${news(QUESTION, "calc(var(--deep) * .58)", "58vw")}
${QUESTION}{grid-area:3/2/4/5}
${FIELD}{grid-area:4/2;align-self:stretch;margin:var(--in) 0;margin-inline-start:var(--in);box-shadow:none}
${FORM}>label.block+:is(label,button){grid-area:4/3;align-self:stretch;margin:var(--in) 0;border-inline-start:2px solid var(--rule);box-shadow:none}
${FORM}>[data-track-bar]{grid-area:4/4;position:relative;align-items:stretch;margin:calc(var(--in) + var(--rim))}
${ALONE}{grid-area:5/2/6/5;margin:0 var(--pad) var(--in)}
${NUMBER}>span{grid-column:2;font-size:1.25rem}
${NUMBER}>:is(code,strong){grid-column:3/5;font-size:calc(var(--deep) * .5)}
${NUMBER}>p{grid-area:4/4;align-self:start;margin:var(--in) 0 0;margin-inline-end:var(--in);padding:1rem var(--out);box-shadow:none;font-family:var(--bk-font-display);font-size:1.5rem;font-weight:800;line-height:1.4}
${ORDERS}{grid-area:3/2/4/5;gap:.5rem;margin:0;padding:.5rem}
${ORDERS}>button{flex:1 1 0;padding:.25rem 1rem}
${SAYS}{grid-area:4/2/5/4;margin:var(--in) 0 0;margin-inline-start:var(--in);padding:1rem var(--out) 1.25rem}
${SAYS}>div{margin-inline:calc(var(--rim) - var(--out))}
${ROAD}{grid-area:5/2/6/4;margin:0 0 .75rem;margin-inline:var(--pad) var(--out)}
${BODY}>[data-track-bar]{grid-area:-2/2/-1/4;bottom:var(--rim);margin:var(--rim);margin-inline-start:calc(var(--in) + var(--rim));margin-bottom:calc(var(--in) + var(--rim))}
${LIVE}{grid-area:-2/4;align-self:start;margin:0;margin-inline-end:var(--in);padding:.75rem var(--out) 0}
${FOR}{grid-area:-2/4;align-self:end;margin:0 0 calc(var(--in) + .25rem);margin-inline-end:var(--pad);padding-inline-start:var(--out)}
${FOUND}:not(:has(>[data-track-bar]))>[data-tracker-live]{grid-area:5/4;align-self:end;margin-bottom:calc(var(--in) + .75rem);box-shadow:none}
${FOUND}:not(:has(>[data-order-number]>p))>[data-track-for]{grid-area:4/4;align-self:start;margin-block:calc(var(--in) + .5rem) 0}
${FOUND}::after{background:linear-gradient(var(--rule) 0 0) right calc(var(--last) - var(--in)) top 0/2px 100% no-repeat,var(--bk-surface-alt)}
${TRACK}${READS_RTL}>div:not(:has(>form))::after{background-position:left calc(var(--last) - var(--in)) top 0,0 0}
}
`;

const LANDS = ["first", "second", "third", "fourth", "fifth"];

/** The large box once `steps` smaller ones are under it. */
const wordOver = (steps: number) =>
  steps ? `${BODY}:has(>[data-track-steps]>:nth-child(${steps})[data-reached]:not([aria-current]))>[data-order-stage]>h1` : WORD;

/** The answer: the question's box lifts off, the parcel comes up, every step
 *  the order has made lands on it, and the news last. Solid things show only
 *  their new picture, or two boxes would shine through each other. */
const BUILDS = `
@supports (view-transition-name:match-element){
@media (prefers-reduced-motion:no-preference){
${BODY}::before{view-transition-name:t1b-parcel;view-transition-class:t1b-solid}
${BODY}::after{view-transition-name:t1b-paper;view-transition-class:t1b-solid}
${NUMBER}>*{view-transition-name:match-element;view-transition-class:o-words}
${STEPS}{view-transition-name:none}
${LANDS.map((place, i) => `${wordOver(i)}{view-transition-class:t1b-news t1b-${place}}`).join("\n")}
${LANDS.slice(0, 4).map((place, i) => `${DONE}:nth-child(${i + 1}){view-transition-name:match-element;view-transition-class:t1b-step t1b-${place}}`).join("\n")}
::view-transition-group(.t1b-solid){animation-duration:.4s;animation-timing-function:cubic-bezier(.2,.8,.2,1)}
::view-transition-old(.t1b-solid){display:none}
::view-transition-new(.t1b-solid){animation:none;mix-blend-mode:normal}
::view-transition-group(.t1b-news){animation-duration:.2s}
::view-transition-old(.t1b-news){animation:t1b-off .16s ease-in both;mix-blend-mode:normal}
::view-transition-new(.t1b-news),::view-transition-new(.t1b-step):only-child{animation:t1b-on .32s cubic-bezier(.3,1.4,.5,1) .2s backwards;mix-blend-mode:normal}
${LANDS.slice(1).map((place, i) => `::view-transition-new(.t1b-${place}),::view-transition-new(.t1b-${place}):only-child{animation-delay:.${i + 3}s}`).join("\n")}
}
@media (prefers-reduced-motion:no-preference) and (min-width:1024px){
${BAR}{view-transition-name:match-element;view-transition-class:o-words}
}
}
@keyframes t1b-off{to{opacity:0;transform:translateY(-12%)}}
@keyframes t1b-on{0%{opacity:0;transform:translateY(-3.5rem)}40%{opacity:1}}
`;

export const TRACKER_CSS = `${PILE}${PHONE}${COMPUTER}${BUILDS}`;
