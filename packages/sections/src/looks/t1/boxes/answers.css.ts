// The boxes look's thank-you page and tracker: the parcel of the order form,
// sent off. What happened to the order is printed on its lid, and its label is
// filled in with what the shopper wrote. On the thank-you page a box that says
// thanks stands on the parcel with the shoes on it, or on a computer beside
// them; on the tracker the carton that the order travels in.

import { HIDE, on } from "../order-parts";
import { digit } from "../title-face";
import { box, PAPER, ROOM_NARROW, ROOM_WIDE } from "./cardboard";
import { boxUnder, news, ON_FRONT, OVER, RULED } from "./order-box";

const IN_ROOM = on("thanks", "track");
const BODY = `${IN_ROOM}>div`;
const STAGE = `${BODY}>[data-order-stage]`;

const SECTION = on("thanks");
const THANKS = `${SECTION}>div`;
/** The box that says thanks, and what stands with it. */
const WORD = `${THANKS}>[data-order-stage]>h1`;
const PIECES = `${THANKS}>[data-order-stage]>[data-thanks-pieces]`;
const ALONE = `${THANKS}>[data-order-stage]:not(:has(>[data-thanks-pieces]))`;
/** The step to read one's own number and address again: being asked for, open,
 *  or taken. */
const WAIT = `${THANKS}>[data-self-confirm=waiting]`;
const CHECK = `${THANKS}>[data-self-confirm=open]`;
const DONE = `${THANKS}>a[data-self-confirm=done]`;
const ASKED = ":has(>:is([data-self-confirm=waiting],[data-self-confirm=open]))";
const QUIET = `${THANKS}:not(${ASKED})`;
/** That the order arrived; a shop that calls every order has a card there. */
const SAID = `${THANKS}>[data-thanks-said]:not([data-testid])`;
const CALL = `${THANKS}>[data-testid=call-card]`;
const CALLS = ":has(>[data-testid=call-card])";
const NUMBER = `${THANKS}>[data-thanks-said]>[data-order-number]`;
const RECAP = `${THANKS}>[data-recap-style]`;
const TOTAL = `${RECAP} .divide-dashed>.justify-between:last-child`;
const STEPS = `${THANKS}>[data-steps-style]`;
const ASIDE = `${THANKS}>[data-thanks-aside]`;
const LINKS = `${THANKS}>div:last-child`;

const NEWS = `:is(${CHECK}>h2,${QUIET}>[data-thanks-said]:not([data-testid])>p:first-child)`;

const PARCEL = `
${IN_ROOM}{--o-panel:transparent;--o-fade:var(--bk-surface-alt);--rule:var(--bk-ink);--say:var(--bk-on-primary);--proud:.375rem;--gap:.5rem;--edge:calc(var(--gap) + var(--proud) + var(--in));--out:.75rem;--pad:calc(var(--edge) + var(--out));--deep:4rem}
${BODY}{position:relative;isolation:isolate}
${BODY}::before,${BODY}::after{content:"";position:absolute;z-index:-1}
${BODY}::before{--face:var(--bk-primary);--lid:var(--deep);${box()}}
${BODY}::after{${PAPER}}
${STAGE}{grid-row:1;overflow:visible}
${STAGE}+*{padding-top:0}
`;

const FILLED = `
${boxUnder(WORD)}
${WORD}{--face:var(--bk-accent);--lid:1.75rem;--line:1.4;position:relative;isolation:isolate;order:1;flex:none;width:auto;padding:${ON_FRONT};text-align:center}
${WORD}:lang(ar) .fit>span>span{translate:0 .05em}
${WORD} .fit.fit>span>span{margin-block:0}
${PIECES}{flex:1 1 0;min-height:0}
${THANKS}>[data-order-stage]{justify-content:flex-end}
${THANKS}>[data-order-stage]>[data-order-parcel]{display:none}
${CHECK}{grid-row:2/span 2;grid-template-rows:var(--deep) repeat(5,auto);padding:0}
${CHECK}>h2{grid-area:1/1/auto/-1}
${CHECK}>dl{grid-area:2/1/4/-1;display:grid;grid-template:subgrid/max-content minmax(0,1fr);margin:var(--in) var(--edge) 0}
${CHECK}>dl>div{display:block;padding:.5rem var(--out) .625rem;box-shadow:${RULED}}
${CHECK}>dl>:nth-child(2){grid-area:2/1/auto/-1;width:0;min-width:100%;box-shadow:none}
${CHECK}>dl>:nth-child(3){grid-area:1/2;border-inline-start:2px solid var(--rule)!important}
${CHECK} dt{font-size:.875rem}
${CHECK} dd{font-size:1.125rem;font-weight:700}
${CHECK} dl>:is(:first-child,:last-child) dd{font-size:min(1.375rem,5.4vw);font-weight:800;line-height:1.35}
${CHECK} dl>:first-child dd{white-space:nowrap}
${CHECK}>a{grid-area:3/2;align-self:start;justify-self:end;min-height:2.75rem;margin:-.375rem var(--edge) 0;padding:0 var(--out);font-size:.9375rem}
${CHECK}>[role=alert]{grid-row:4}
${CHECK}>button{grid-row:5}
${CHECK}>p:last-child{grid-row:6;margin:.875rem var(--pad) 0;font-size:1rem}
${WAIT}{grid-row:2/span 2;grid-template-rows:var(--deep) 4.25rem 1fr;align-content:stretch;gap:0;min-height:calc(var(--deep) + 17rem);padding:0}
${WAIT}>i{align-self:center;margin:0 var(--pad)}
${WAIT}>i:first-child{height:1.5rem;background:color-mix(in srgb,var(--say) 26%,transparent)}
${WAIT}>i+i{align-self:end;height:2.25rem}
${WAIT}>i+i+i{align-self:start;margin-top:1rem}
${SAID},${CALL}{gap:0;margin:0;padding:0}
${SAID}>p+p{margin:.875rem var(--pad) 0;font-size:1rem;line-height:1.7}
${THANKS}${ASKED}>[data-thanks-said]>p+p{margin-top:0}
${CALL}>:not([data-order-number]){margin:1rem var(--pad) 0}
${CALL} :is(a,button)[style]{border-radius:0!important}
${SECTION}:has([data-testid=call-card]):not(:has([data-self-confirm=waiting],[data-self-confirm=open])){--deep:2rem}
${DONE}{margin:var(--in) var(--edge) 0;padding:.875rem var(--out);border-radius:0;background:var(--o-side);color:var(--o-on-side)}
${NUMBER}{margin:1rem var(--edge) 0;padding:.5rem var(--out) .625rem;box-shadow:${OVER},${RULED}}
${NUMBER}>span{font-size:.875rem;line-height:1.5}
${NUMBER}>code{font-weight:800}
:is(${RECAP},${STEPS}){margin:1.5rem var(--pad) 0;padding:0}
:is(${RECAP},${STEPS})>div:first-child{margin:0 0 .75rem}
:is(${RECAP},${STEPS}) h2{font-weight:800}
${RECAP} ul{--mark:2.75rem;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:.875rem 0}
:is(${RECAP} li,${RECAP} li>div){display:grid;grid-template-columns:subgrid;grid-column:1/-1;align-items:start;padding:0}
:is(${RECAP} li>div>span:first-child,${RECAP} li>div>span:first-child>span:first-child){display:contents}
${RECAP} li>div{gap:0}
${RECAP} ul:not(:has([data-variant-size])){grid-template-columns:0 minmax(0,1fr) auto}
${RECAP} [data-recap-name]{grid-area:1/2/2/-1;font-size:1.0625rem;font-weight:700;line-height:1.45}
${RECAP} [data-variant-rest]{grid-area:2/2;font-size:.9375rem;line-height:1.5}
${RECAP} ul:has([data-variant-size]) :is([data-recap-name],[data-variant-rest],li>div>span:first-child>bdi){padding-inline-start:.75rem}
${RECAP} [data-variant-size]{grid-area:1/1/4/2;align-self:start;display:grid;place-items:center;min-width:var(--mark);height:var(--mark);padding:0 .375rem;background:var(--bk-ink);color:var(--bk-surface-alt);font-family:var(--bk-font-display);font-size:min(var(--mark) * .56,var(--mark) * .88 / (var(--chars) * ${digit(0.6)}));font-weight:800;line-height:1;direction:ltr}
${RECAP} li>div>span:first-child>bdi{grid-area:3/2;color:inherit;font-size:.9375rem;font-weight:700;line-height:1.5}
:is(${RECAP} [data-recap-count="1"]>div>span:first-child>bdi,${RECAP} [data-variant-sep]){${HIDE}}
${RECAP} li>div>span:last-child{grid-area:2/3/4/4;justify-self:end;padding-inline-start:.75rem;font-family:var(--bk-font-display);font-size:1.125rem;font-weight:800;line-height:1.4}
${RECAP} [data-recap-line]>div>span:first-child{display:block;grid-area:1/1/2/3}
${RECAP} [data-recap-line]>div>span:last-child{grid-row:1}
${RECAP} [data-recap-line]>div>span:first-child>span:first-child{display:inline}
${TOTAL}{margin:.875rem calc(var(--out) * -1) 0;padding:.5rem var(--out);box-shadow:${OVER},${RULED}}
${TOTAL}>span:last-child{font-weight:800}
${STEPS} ol{gap:.875rem}
${STEPS} ol>li{margin:0}
${ASIDE}{margin:1.5rem var(--edge) 0;padding:.875rem var(--out) 0;border-radius:0;background:none;box-shadow:${OVER}}
${ASIDE} button{background:var(--bk-ink)!important;color:var(--bk-surface-alt)}
${LINKS}>:last-child{margin-block:1.25rem}
@media (prefers-reduced-motion:no-preference){
${THANKS}>[data-order-stage]{clip-path:inset(0 -2rem -2rem)}
${PIECES}>span{transform-origin:50% 100%;animation:t1b-arrive .8s backwards}
}
@keyframes t1b-arrive{0%{transform:translateY(calc(-100cqh - var(--over) - 1rem));animation-timing-function:cubic-bezier(.4,0,.9,.7)}48%{transform:none;animation-timing-function:ease-out}60%{transform:scale(1.025,.95);animation-timing-function:ease-in-out}78%{transform:translateY(-1.6%) scale(.995,1.01);animation-timing-function:ease-in-out}to{transform:none}}
`;

/** A phone: the shoes on the box, the box on the parcel. The fewer pieces, the
 *  larger they stand. As long as the step is open its button is the only bar;
 *  the links wait at the end of the label. */
const PHONE = `
@media (max-width:1023px){
${BODY}{grid-template-rows:auto var(--deep) repeat(22,auto) 1fr auto;padding-bottom:1.25rem;${ROOM_NARROW}}
${BODY}::before{grid-area:2/1/-1/-1;inset:0 var(--gap)}
${BODY}::after{grid-area:3/1/-1/-1;inset:var(--in) var(--edge) calc(var(--bar) + var(--in))}
${SECTION}{--most:25rem;--free:clamp(15rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 14.5rem,var(--most))}
${SECTION}:has([data-thanks-pieces="2"]){--most:29rem}
${SECTION}:has([data-thanks-pieces="1"]){--most:33rem}
${WORD}{margin:0 calc(var(--gap) + 1rem)}
${WORD}>span{padding:.375rem .75rem 0}
${WORD} .fit.fit{--fit-max:calc(var(--free) * .3 / var(--stack))}
${PIECES}{margin:0 calc(var(--gap) + 1.375rem)}
${SECTION}:not(:has([data-thanks-pieces])){--most:20rem}
${ALONE}>h1 .fit.fit{--fit-max:calc(var(--free) * .46 / var(--stack))}
${news(NEWS, "2.25rem", "100vw - 4.75rem")}
${QUIET}>[data-thanks-said]:not([data-testid]){grid-row:2/span 4;grid-template-rows:subgrid}
${QUIET}>[data-thanks-said]:not([data-testid])>p+p{grid-row:3}
${QUIET}>[data-thanks-said]:not([data-testid])>[data-order-number]{grid-row:4}
${QUIET}${CALLS}>div:last-child::before{content:"";grid-area:2/1/auto/-1}
${QUIET}${CALLS}:not(:has(>a[data-self-confirm=done]))>[data-thanks-said]>[data-order-number]{margin-top:var(--in);padding-top:.75rem;box-shadow:${RULED}}
${DONE}{grid-row:3}
${THANKS}${ASKED}>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){position:relative;bottom:auto}
}
@media (min-width:640px) and (max-width:1023px){
${IN_ROOM}{--gap:max(1rem,calc(50vw - 21rem));--out:1.25rem;--deep:5.5rem}
${SECTION}{--most:30rem;--belt:calc(var(--gap) - .5rem)}
${SECTION}:has([data-thanks-pieces="2"]){--most:32rem}
${SECTION}:has([data-thanks-pieces="1"]){--most:34rem}
${WORD}{--lid:2.25rem;width:27rem;margin:0 auto}
${PIECES}{width:26rem;margin:0 auto}
${news(NEWS, "3rem", "34rem")}
${CHECK} dl>:is(:first-child,:last-child) dd{font-size:1.75rem}
${CHECK}>button{width:auto;margin-inline:var(--belt);padding-inline-start:calc(var(--pad) - var(--belt))}
${LINKS}>.bg-bk-primary{margin-inline-start:var(--belt);padding-inline-start:calc(var(--pad) - var(--belt))}
${LINKS}>[data-soft-whatsapp],${LINKS}>.bg-bk-primary:first-child{margin-inline-end:var(--belt)}
}
`;

/** A computer: the parcel of the order form, as wide as it was there, with the
 *  list of what is in it on the second part of the label. The first screen
 *  holds all of it: the button, and beside it the total. The button is the one
 *  of the step; where nothing is asked, it is the way to follow the order. */
const COMPUTER = `
@media (min-width:1024px){
${SECTION}{--in:.875rem;--out:1.25rem;--pad:calc(var(--in) + var(--out));--rim:.625rem;--floor:1.25rem;--tall:100svh - var(--t1-promo,0px) - var(--o-top);--h:min(var(--tall),56rem);--deep:clamp(3.5rem,12svh - 2.25rem,6rem);--wide:min(100vw - 3rem,74rem);--list:clamp(20rem,30vw,27rem);--row:calc(var(--bar) + var(--rim) * 2);--label:clamp(24.5rem,46svh,30rem);--free:clamp(11rem,var(--tall) - var(--deep) - var(--label) - var(--floor),26rem)}
${THANKS}{grid-template-columns:minmax(0,1fr) minmax(0,calc(var(--wide) - var(--list))) minmax(0,calc(var(--list) - var(--side) - var(--in))) calc(var(--side) + var(--in)) minmax(0,1fr);grid-template-rows:calc(var(--free) + var(--over)) var(--deep) repeat(4,auto) minmax(min-content,1fr) repeat(8,auto);min-height:0;padding-bottom:var(--floor);${ROOM_WIDE}}
${SECTION}:has([data-recap-style] li:nth-child(4)){--label:clamp(24.5rem,49svh,31rem)}
${THANKS}::before{grid-area:2/2/-1/5;inset:0 calc(var(--proud) * -1)}
${THANKS}::after{grid-area:3/2/-1/5;inset:var(--in)}
${THANKS}>[data-order-stage]{grid-area:1/2/2/5;align-self:stretch;position:relative;top:auto;flex-direction:row;align-items:flex-end;gap:1.5rem;height:auto;margin:0;padding:calc(var(--over) + .5rem) 1.25rem 0}
${WORD}{--lid:clamp(1.75rem,4svh,2.5rem);order:0;width:clamp(15rem,25vw,22rem)}
${WORD}>span{padding:.25rem .75rem 0}
${WORD} .fit.fit{--fit-max:calc((var(--free) - var(--lid) - var(--in) * 2 - 1.5rem) / (1.4 * var(--stack)))}
${PIECES}{--largest:23rem;flex:1 1 0;align-self:stretch;height:auto;margin:0}
${ALONE}{justify-content:flex-start}
${ALONE}>h1{width:min(46vw,44rem)}
${news(NEWS, "calc(var(--deep) * .58)", "58vw")}
${CHECK}{grid-area:2/2/9/3;grid-template:subgrid/minmax(0,1fr);margin:0}
${CHECK}>dl{grid-area:2/1/4/2;grid-template-columns:repeat(2,minmax(max-content,1fr));margin:var(--in) 0 0;margin-inline-start:var(--in)}
${CHECK}>dl>div{padding:.625rem var(--out) .75rem}
${CHECK}>dl>:nth-child(2){box-shadow:${RULED}}
${CHECK} dt{font-size:1rem}
${CHECK} dd{font-size:1.25rem}
:is(${CHECK} dl>:is(:first-child,:last-child) dd,${NUMBER}>code){font-size:clamp(1.625rem,2.1vw,2.25rem);line-height:1.35}
${CHECK}>a{grid-area:3/1;margin:.25rem 0 0;font-size:1rem}
${CHECK}>p:last-child{grid-area:4/1;margin:1rem var(--out) 0;margin-inline-start:var(--pad);font-size:1.0625rem}
${CHECK}>[role=alert]{grid-area:6/1;align-self:end;bottom:var(--row);margin-inline-start:var(--in)}
${CHECK}>button{grid-area:7/1;bottom:var(--rim);width:auto;margin:var(--rim);margin-inline-start:calc(var(--in) + var(--rim))}
${WAIT}{grid-area:2/2/9/3;grid-template-rows:var(--deep) 6rem 1fr;min-height:calc(var(--deep) + var(--label));margin:0}
${SAID}{display:contents}
${SAID}>p:first-child{grid-area:2/2/3/5}
${SAID}>p+p{grid-area:6/2;margin:.25rem var(--out) 0;margin-inline-start:var(--pad);font-size:1.0625rem}
${NUMBER}{grid-area:3/3/4/5;align-content:start;margin:var(--in) 0 0;margin-inline-end:var(--in);padding:.625rem var(--out) .75rem;border-inline-start:2px solid var(--rule);box-shadow:${RULED}}
${NUMBER}>span{font-size:1rem}
${RECAP}{grid-area:4/3/9/5;display:flex;flex-direction:column;min-height:calc(var(--label) - var(--in) * 2 - 5.5rem);margin:0;margin-inline-end:var(--in);border-inline-start:2px solid var(--rule)}
${RECAP}>div:first-child{display:none}
${RECAP} .divide-dashed{flex:1;display:flex;flex-direction:column}
${RECAP} ul{--mark:3rem;gap:.625rem 0;padding:1rem var(--out)}
${RECAP} ul:has(>:last-child:nth-child(3)){--mark:3.75rem;gap:1rem 0}
${RECAP} ul:has(>:last-child:nth-child(2)){--mark:5.5rem;gap:1rem 0}
${TOTAL}{position:sticky;bottom:0;align-items:center;min-height:var(--row);margin:auto 0 0;background:var(--bk-surface-alt);box-shadow:${OVER}}
${TOTAL}::before{content:"";position:absolute;inset:auto 0 100%;height:1rem;background:linear-gradient(transparent,var(--bk-surface-alt))}
${TOTAL}>span:last-child{font-size:clamp(1.75rem,2.4vw,2.5rem)}
${STEPS}{grid-area:9/2/10/5;margin:0 var(--in);padding:1.25rem var(--out) 1.5rem;box-shadow:${OVER}}
${STEPS} ol{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 2rem}
${LINKS}::before{content:"";grid-area:-2/2/-1/5;margin:0 var(--in);box-shadow:${OVER}}
${LINKS}>:last-child{grid-area:-2/2;align-self:center;margin:1.25rem var(--pad)}
${LINKS}>:is(.bg-bk-primary,[data-soft-whatsapp]){width:auto;margin:var(--rim) 0!important}
${LINKS}>.bg-bk-primary.bg-bk-primary.bg-bk-primary{grid-area:-2/3;margin-inline-start:var(--rim)!important}
${LINKS}>[data-soft-whatsapp]{grid-area:-2/4;margin-inline-end:calc(var(--in) + var(--rim))!important}
${THANKS}${ASKED}>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){position:relative;bottom:auto}
${QUIET}>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){bottom:var(--rim)}
${QUIET}>div:last-child>.bg-bk-primary.bg-bk-primary.bg-bk-primary{grid-area:8/2;margin-inline:calc(var(--in) + var(--rim)) calc(var(--side) + var(--rim))!important}
${QUIET}>div:last-child>.bg-bk-primary.bg-bk-primary.bg-bk-primary:first-child{margin-inline-end:var(--rim)!important}
${QUIET}>div:last-child>[data-soft-whatsapp]{grid-area:8/2;justify-self:end;width:var(--side);margin-inline-end:var(--rim)!important}
${THANKS}>[data-order-stage]+a[data-self-confirm=done]{grid-area:3/2;margin:var(--in) 0 0;margin-inline-start:var(--in);padding:.875rem var(--out)}
${QUIET}>[data-thanks-said]>p+p{margin-top:1.25rem}
${QUIET}:not(:has(>a[data-self-confirm=done]))>[data-thanks-said]>p+p{grid-row:3;align-self:center;margin-top:var(--in)}
${QUIET}:not(:has(>[data-testid=call-card]))>[data-steps-style]{grid-area:7/2;margin:1rem 0 0;margin-inline-start:var(--in);box-shadow:none}
${THANKS}${CALLS}>[data-recap-style]{grid-row:3/9}
${CALL}{grid-area:9/2/10/5;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:center;gap:0 2rem;margin:0 var(--in);padding:1.25rem var(--out) 1.5rem;box-shadow:${OVER}}
${CALL}>:not([data-order-number]){margin:0}
${CALL}>p[role=status]:first-of-type{grid-column:1/-1}
${CALL}>[data-order-number]{grid-area:2/2;align-self:start;margin:0;padding:0;border:0;box-shadow:none}
${CALL}>div:not([data-order-number]):nth-of-type(2){grid-area:2/1}
${CALL}>:nth-child(n+4){margin-top:1.25rem}
${THANKS}${CALLS}${ASKED}>[data-steps-style]{grid-row:10}
${QUIET}${CALLS}>div:last-child::after{content:"";grid-area:2/2/auto/5}
${CALL}>button{place-self:start}
${QUIET}>[data-testid=call-card]{grid-area:4/2/8/3;margin-inline-end:0;padding-top:calc(var(--in) + 1.25rem);box-shadow:none}
${ASIDE}{grid-column:2/5;margin:0 var(--in);padding:1rem var(--out) 1.25rem}
}
@media (min-width:1024px) and (max-height:50rem){
${RECAP} ul{padding-top:.75rem}
${RECAP} ul:has(>:last-child:nth-child(3)){--mark:3.25rem;gap:.5rem 0}
}
`;

export const ANSWERS_CSS = `${PARCEL}${FILLED}${PHONE}${COMPUTER}`;
