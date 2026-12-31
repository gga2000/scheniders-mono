// The Lapis look's thank-you page. The slip of the order form lies where it
// did, filled in, with what was bought still over its torn edge, and the
// jeweller's lens lies on the velvet and shows the thanks large.

import { HIDE, on, READS_RTL } from "../order-parts";
import { underLens } from "./lens.css";
import { laid } from "./order-jewels";
import { ON_PAPER, onSheet, SHEET } from "./paper";
import { SLIP, STRIP, STRIP_HIGH } from "./table";
import { GOLD } from "./velvet";

const SECTION = on("thanks");
const THANKS = `${SECTION}>div`;
const STAGE = `${THANKS}>[data-order-stage]`;
const WORD = `${STAGE}>h1`;
const PIECES = `${STAGE}>[data-thanks-pieces]`;
/** The section of an order with `n` pieces to show. */
const having = (n: number) => `${SECTION}:has([data-thanks-pieces="${n}"])`;
/** The section of an order that no photo was kept of: the lens lies alone. */
const BARE = `${SECTION}:not(:has([data-thanks-pieces]))`;
/** The step to read one's own number and address again: being looked up, and
 *  open. */
const WAIT = `${THANKS}>[data-self-confirm=waiting]`;
const CHECK = `${THANKS}>[data-self-confirm=open]`;
const ASKED = ":has(>:is([data-self-confirm=waiting],[data-self-confirm=open]))";
const QUIET = `${THANKS}:not(${ASKED})`;
/** That the order arrived; a shop that calls every order has a card there. */
const SAID = `${THANKS}>[data-thanks-said]:not([data-testid])`;
const CALL = `${THANKS}>[data-testid=call-card]`;
const NUMBER = `${THANKS}>[data-thanks-said]>[data-order-number]`;
const RECAP = `${THANKS}>[data-recap-style]`;
const BILL = `${RECAP}>.divide-dashed`;
const ROW = `${BILL} li>div`;
const STEPS = `${THANKS}>[data-steps-style]`;
const ASIDE = `${THANKS}>[data-thanks-aside]`;
const LINKS = `${THANKS}>div:last-child`;
const FOLLOW = `${LINKS}>.bg-bk-primary`;
const CHAT = `${LINKS}>[data-soft-whatsapp]`;
/** The first words on the paper: that the order arrived. */
const NEWS = `:is(${CHECK}>h2,${QUIET}>[data-thanks-said]:not([data-testid])>p:first-child)`;

/** A part of the paper whose own parts stand in the paper's three columns:
 *  what it is, what it says, and what can be done with it. */
const COLUMNS = "display:grid;grid-template-columns:subgrid";
const LABEL = "grid-column:1;padding-inline-end:var(--apart);font-family:var(--bk-font-body);font-size:var(--told);font-weight:500;line-height:1.5";

/** `--on` are the paper's columns on the page, `--first` what the step takes of
 *  it: its place is kept while it is being looked up. */
const PRINTED = `
${SECTION}{--o-panel:transparent;--jewel:0rem;--view:calc(100svh - var(--t1-promo,0px) - var(--o-top));overflow-x:clip}
${THANKS}{position:relative;isolation:isolate}
${THANKS}::before{content:"";position:absolute;z-index:-1;${SHEET}}
${THANKS}>:not([data-order-stage]){grid-column:var(--on);margin-inline:0;${ON_PAPER}}
${STAGE}{height:auto;overflow:visible}
${underLens(WORD)}
${laid(`${PIECES}>span`)}
${PIECES}>span{overflow:visible}
${STAGE}>[data-order-parcel]{display:none}
:is(${CHECK},${SAID},${STEPS},${ASIDE}){${COLUMNS};gap:0;margin-block:0}
:is(${CHECK}>dl,${CHECK}>dl>div,${NUMBER},${STEPS}>ol,${STEPS} ol>li){${COLUMNS};grid-column:1/-1;gap:0;margin:0}
${CHECK}>dl>div,${NUMBER},${STEPS} ol>li{align-items:baseline;padding:var(--air) 0}
${CHECK} dt{${LABEL}}
${CHECK} dl>:nth-child(n) dd:nth-child(n){grid-column:2/-1;font-family:var(--bk-font-body);font-size:var(--write);font-weight:700;line-height:1.5}
${CHECK} dl>:is(:first-child,:last-child):nth-child(n) dd:nth-child(n){font-size:calc(var(--write) * 1.25)}
${CHECK}>:is(h2,p),${NEWS},${SAID}>p{grid-column:1/-1;margin:0}
${WAIT}{gap:1.25rem;min-height:var(--first)}
${WAIT}>i:nth-child(n){width:78%;height:calc(var(--write) * 1.75);border-radius:.25rem}
${WAIT}>i:nth-child(n+2){width:48%;height:var(--write)}
${WAIT}>i:nth-child(3){width:62%}
${CHECK}>dl{grid-row:2}
${CHECK}>a{grid-area:3/2/auto/-1;justify-self:start;margin:-.375rem 0 0;font-size:var(--told)}
${CHECK}>[role=alert]{grid-row:5;margin:.5rem 0 0;padding:.625rem 1rem;border-radius:var(--t1-r)}
${CHECK}>button{grid-area:6/1/auto/-1}
${CHECK}>p:last-child{grid-row:7;margin:.5rem 0 0;font-size:var(--told)}
${NEWS}{font-family:var(--o-face);font-weight:900;line-height:1.35}
${SAID}>p+p{font-size:var(--told);line-height:1.7}
${NUMBER}>span{${LABEL}}
${NUMBER}>code{grid-column:2;font-size:calc(var(--write) * 1.25);font-weight:700;line-height:1.5}
${NUMBER}>button{justify-self:end;min-width:0;padding-inline-start:.75rem;font-size:var(--told)}
${CALL},${CALL}>div:nth-child(n){${COLUMNS};gap:0}
${CALL}>:nth-child(n){grid-column:1/-1;max-width:none;margin:1.25rem 0 0}
${CALL}>[data-order-number]:nth-child(n){margin:0}
${CALL}>button{justify-self:start}
${CALL}>div>span:first-child:nth-child(n){${LABEL}}
${CALL}>div:not([data-order-number])>:nth-child(n+2){grid-column:2/-1;justify-self:start;margin-inline:0}
${CALL} [data-testid=call-card-number]{font-size:calc(var(--write) * 1.25);font-weight:700;line-height:1.5}
${CALL} :is(a[download],button[style]){border-radius:var(--t1-r)!important}
${RECAP}{padding:0}
${RECAP}>div:first-child{${HIDE}}
${BILL}{margin-top:.75rem;padding:1.125rem 0 1.25rem;background:linear-gradient(var(--print) 0 0) 0 0/100% 2px no-repeat}
${BILL} ul{display:grid;gap:.375rem}
${ROW} span{font-size:var(--told)}
${BILL} [data-variant-size]{display:inline-grid;place-items:center;min-width:1.875rem;height:1.875rem;margin-inline:.25rem;padding:.1875rem;border-radius:2rem;background:linear-gradient(var(--paper) 0 0) content-box,${GOLD};box-shadow:0 1px 1px color-mix(in srgb,var(--print) 40%,transparent);font-size:.8125rem;font-weight:700;line-height:1;vertical-align:middle;direction:ltr}
:is(${BILL} [data-recap-count="1"]>div>span:first-child>bdi,${BILL} [data-variant-sep]){${HIDE}}
${BILL} [data-variant-rest]{margin-inline-start:.5em;color:var(--bk-ink-faint)}
${STEPS}{padding:0}
${STEPS}>div:first-child{grid-column:1/-1;margin:0 0 .25rem}
${STEPS} ol :is(li>div,li>div>div){display:contents}
${STEPS} ol p:nth-child(1){${LABEL};font-weight:700}
${STEPS} ol p:nth-child(2){grid-column:2/-1;font-size:var(--told);line-height:1.6}
${ASIDE}{align-items:baseline;padding:1.25rem 0 0;border-radius:0;background:none}
${ASIDE}>.material-symbols-outlined{display:none}
${ASIDE}>div:first-of-type:has(>p){display:contents}
${ASIDE} :is(p,div):nth-child(n){grid-column:2/-1}
${ASIDE} p:nth-child(n){font-family:var(--bk-font-body);font-size:var(--told);line-height:1.6}
${ASIDE} p:nth-child(n):first-child{${LABEL};font-weight:700}
${ASIDE} button{background:var(--o-field)!important}
${LINKS}>:last-child{grid-column:var(--on);margin-inline:0}
`;

/** `--words` is what the first screen keeps free for the first words of the
 *  paper, the same in every state of the page, so the lens keeps its size.
 *  While the step is open its button lies on the paper, at the foot of the
 *  first screen; after it the strip of the cart and the form comes back. */
const PHONE = `
@media (max-width:1023px){
${onSheet("thanks").replace("{", " [data-self-confirm=open]{")}
${SECTION}{--on:1/-1;--rim:.75rem;--edge:1rem;--pad:calc(var(--rim) + var(--edge));--apart:min(1rem,3.4vw);--told:.9375rem;--names:calc(var(--told) * 8);--write:clamp(1rem,4.6vw,1.125rem);--air:clamp(.125rem,(100svh - 38rem) * .06,.375rem);--words:clamp(14rem,29svh,15.5rem);--R:clamp(4.5rem,(var(--view) - ${STRIP_HIGH} - var(--words) - var(--jewel) - 1rem) / 2,40vw);--scene:calc(var(--R) * 2 + var(--jewel) * .5 + 1rem);--first:calc(var(--view) - var(--scene))}
${having(1)}{--jewel:min(40vw,12rem,28svh - 4.5rem)}
${having(2)}{--jewel:min(36vw,11rem,26svh - 4.5rem)}
${having(3)}{--jewel:min(30vw,10rem,26svh - 4.5rem)}
${having(4)}{--jewel:min(23.5vw,8rem,26svh - 4.5rem)}
${BARE}{--jewel:1.25rem}
${BARE}>div>[data-order-stage]{padding-bottom:1.5rem}
:is(${having(3)},${having(4)}) [data-order-stage]>h1{translate:calc(var(--in) * max(0rem,50vw - var(--R) * .7 - var(--jewel) * .5 - 1rem))}
${THANKS}{grid-template-columns:fit-content(var(--names)) minmax(0,1fr) auto;padding:0 var(--pad)}
${THANKS}::before{grid-area:2/1/-1/-1;inset:0 calc(var(--edge) * -1)}
${STAGE}{align-items:center;margin-inline:calc(var(--pad) * -1);padding-top:calc(var(--over) + .25rem)}
${PIECES}{flex:none;display:flex;justify-content:center;width:100%;height:var(--jewel);margin:.75rem 0 calc(var(--jewel) * -.5);container-type:normal}
${PIECES}>span:nth-child(n){flex:none;width:var(--jewel);height:var(--jewel)}
${STAGE}+*{padding-top:max(1.5rem,var(--jewel) * .5 + .5rem)}
${STAGE}+a[data-self-confirm=done]{margin-top:calc(var(--jewel) * .5 + .75rem);padding:.75rem 1rem}
${NEWS}{font-size:min(var(--write) * 1.65,(100vw - var(--pad) * 2) / (var(--letters,24) * .5))}
${CHECK}{grid-template-rows:repeat(3,auto) minmax(0,1fr) repeat(3,auto);min-height:var(--first)}
${CHECK}::after{content:"";grid-area:6/1/auto/-1;align-self:end;position:sticky;bottom:0;z-index:20;height:calc(var(--pill) + var(--foot) + .75rem);margin-top:-.75rem;background:linear-gradient(transparent,var(--paper) .625rem)}
${CHECK}>button{bottom:var(--foot);margin-bottom:var(--foot)}
${LINKS}>:is(.bg-bk-primary,[data-soft-whatsapp]){position:static;margin:0 0 1.25rem}
${FOLLOW}:nth-child(n){grid-area:-2/1/auto/3;margin-inline-end:.5rem}
${CHAT}{grid-area:-2/3}
${THANKS}${ASKED}{padding-bottom:1.25rem}
${QUIET}::before{inset-block-end:calc(${STRIP_HIGH} + .75rem)}
${QUIET}::after{content:"";grid-area:-2/1/auto/-1;align-self:end;position:sticky;bottom:0;z-index:19;height:${STRIP_HIGH};margin-inline:calc(var(--pad) * -1);${STRIP}}
${QUIET}>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){position:sticky;bottom:var(--foot);margin-block:.5rem var(--foot)}
${QUIET}>div:last-child>.bg-bk-primary:nth-child(n){margin-inline-start:calc(var(--rim) - var(--pad))}
${QUIET}>div:last-child>[data-soft-whatsapp]{margin-inline-end:calc(var(--rim) - var(--pad))}
${QUIET}>div:last-child>:last-child{margin-bottom:2rem}
}
`;

/** On the smallest phones the order's number needs a line of its own beside
 *  its button. */
const SMALL = `
@media (max-width:21.5rem){
${NUMBER}>span{grid-column:1/-1;margin-bottom:-.25rem}
${NUMBER}>code{grid-column:1/3}
}
`;

/** On a tablet the slip is no wider than one reads a line in one go. */
const TABLET = `
@media (min-width:640px) and (max-width:1023px){
${SECTION}{--rim:max(1.25rem,50vw - 19rem);--edge:1.75rem;--told:1.1875rem;--names:calc(var(--told) * 11.5);--write:1.375rem;--words:21rem;--R:clamp(7rem,(var(--view) - ${STRIP_HIGH} - var(--words) - var(--jewel) - 1rem) / 2,17rem)}
${having(1)}{--jewel:min(17rem,22svh)}
${having(2)}{--jewel:min(15rem,20svh)}
${having(3)}{--jewel:min(12.5rem,20svh)}
${having(4)}{--jewel:min(9.5rem,20svh)}
}
`;

/** What was bought lies down the side the page is read from, over the slip's
 *  edge; the lens fills the other side. The velvet between them stays. */
const COMPUTER = `
@media (min-width:1024px){
${SECTION}{${SLIP};--on:2/5;--pad:0rem;--fall:.875rem;--lean:.375;--near:calc((100vw - var(--slip)) * var(--lean));--far:calc((100vw - var(--slip)) * (1 - var(--lean)));--lap:calc(var(--edge) - .75rem);--apart:1.25rem;--told:clamp(1rem,1.1vw,1.25rem);--names:min(var(--told) * 11.5,(var(--slip) - var(--edge) * 2) * .41);--write:clamp(1.125rem,1.32vw,1.5rem);--air:.375rem;--first:calc(var(--write) * 21);--R:min(var(--far) * .42,var(--view) * .31,18rem)}
${onSheet("thanks")}
${THANKS}{grid-template-columns:calc((100% - var(--slip)) * var(--lean) + var(--edge)) fit-content(var(--names)) minmax(0,1fr) auto calc((100% - var(--slip)) * (1 - var(--lean)) + var(--edge));grid-template-rows:repeat(26,auto);align-content:start;min-height:calc(var(--view) + var(--over));padding:calc(var(--over) + 1rem) 0 clamp(1.25rem,3svh,2.5rem)}
${THANKS}::before{grid-area:1/2/-1/5;inset:0 calc(var(--edge) * -1)}
${STAGE}{display:contents}
${WORD}{grid-area:1/5/-1/auto;align-self:start;justify-self:center;margin-top:calc(var(--view) * .43 - var(--R) - 1rem)}
${PIECES}{grid-area:1/2/-1/5;position:absolute;inset:0;display:block;pointer-events:none;container-type:normal}
${/* How far down the screen a piece lies, how tall it is, and whether it
     lies at the slip (0) or out at the edge of the table (1). */ [
  [[0.1, 0.66, 0]],
  [[0.02, 0.46, 0], [0.46, 0.46, 0]],
  [[0, 0.36, 0], [0.3, 0.36, 1], [0.6, 0.36, 0]],
  [[0, 0.3, 0], [0.2, 0.3, 1], [0.44, 0.3, 0], [0.65, 0.3, 1]],
].map((all, n) => all.map(([at, tall, off], i) => `${STAGE}>[data-thanks-pieces="${n + 1}"]>:nth-child(${i + 1}){--at:${at};--tall:${tall};--off:${off}}`).join("")).join("\n")}
${PIECES}>span:nth-child(n){--w:min((var(--near) + var(--lap) - .75rem) / (1 - var(--bare)),var(--view) * var(--tall));position:absolute;top:calc(var(--view) * var(--at));inset-inline-end:calc(100% + var(--edge) - var(--lap) - var(--w) * var(--bare) + max(0rem,var(--near) + var(--lap) - .75rem - var(--w) * (1 - 2 * var(--bare))) * var(--off));width:var(--w);height:var(--w)}
${STAGE}+*{padding-top:1.5rem}
${STAGE}+a[data-self-confirm=done]{margin-top:1.75rem;padding:.75rem 1rem}
${NEWS}{font-size:min(clamp(1.75rem,2.3vw,2.75rem),(var(--slip) - var(--edge) * 2) / (var(--letters,24) * .5))}
${BARE}{--lean:.16;--R:min(var(--far) * .36,var(--view) * .36,21rem)}
${CHECK}>button{position:static;margin-top:.75rem}
${LINKS}>:is(.bg-bk-primary,[data-soft-whatsapp]):nth-child(n){align-self:end;margin:0 0 1.25rem}
${FOLLOW}.bg-bk-primary.bg-bk-primary{grid-area:-2/2/auto/4;margin-inline-end:.5rem}
${THANKS}${ASKED}>div:last-child>*{position:static}
${QUIET}>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){bottom:1.25rem}
${CHAT}:nth-child(n){grid-area:-2/4;justify-self:end}
${QUIET}::after{content:"";grid-area:-2/2/auto/5;align-self:end;position:sticky;bottom:0;z-index:19;height:calc(var(--pill) + 2.25rem);margin-inline:calc(var(--edge) * -1);border-radius:0 0 .25rem .25rem;background:linear-gradient(transparent,var(--paper) 1rem);--paper:inherit}
}
`;

/** The lens slides in from the side its handle points to, above the paper, and
 *  what it shows stays on the cloth; then the pieces are laid down one by one. */
const MOTION = `
${SECTION}{--in:1}
${SECTION}${READS_RTL}{--in:-1}
@media (prefers-reduced-motion:no-preference){
${WORD}{animation:t1l-lens .95s cubic-bezier(.22,.8,.24,1) backwards}
${WORD} .fit:nth-child(n)>span{animation:t1l-word .95s cubic-bezier(.22,.8,.24,1) backwards}
${PIECES}>span:nth-child(n){animation:t1l-lay .5s cubic-bezier(.2,.8,.2,1) backwards}
${[1, 2, 3, 4].map((n) => `${PIECES}>:nth-child(${n}):nth-child(n){animation-delay:${450 + n * 90}ms}`).join("")}
}
@keyframes t1l-lens{from{transform:translate(calc(var(--in)*var(--R)*3.4),calc(var(--R)*.4))}}
@keyframes t1l-word{from{transform:translate(calc(var(--in)*var(--R)*-5.1),calc(var(--R)*-.6))}}
@keyframes t1l-lay{from{opacity:0;transform:translateY(-1.25rem) scale(1.06)}}
`;

export const ANSWERS_CSS = `${PRINTED}${PHONE}${SMALL}${TABLET}${COMPUTER}${MOTION}`;
