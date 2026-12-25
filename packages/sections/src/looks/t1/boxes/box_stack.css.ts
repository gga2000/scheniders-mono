// The opening stack, drawn flat: a lid edge, a front, one side face, one
// contact shadow. A string (never in a client file) hoisted once per page.
//
// The summary is the box end. On a phone the open box takes the full width:
// its end hides and the piece stands on the wide box instead. From 1024px
// the end stays in the stack, pulled out, and the piece stands beside the
// tower on a wide box on the same floor. Only summaries are transformed, so
// the contents can be placed against the whole section.

export const CARD_GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .16 0'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** A size in the big-screen drawing: `px` on a normal computer screen. */
const u = (px: number) => `calc(var(--u)*${px / 16})`;

export const BOX_STACK_CSS = `
.bxs{--dark:var(--bk-primary);--blue:var(--bk-accent);--paper:var(--bk-surface-alt);--lidh:20px;--pad:9px;padding:10px 16px 40px;color:var(--bk-ink);overflow:clip}
.bxs-in{position:relative;max-width:var(--look-room,72rem);margin:0 auto}
.bxs-rtl{direction:rtl}
.bxs h1{font-family:var(--bk-font-display);font-weight:700;font-size:clamp(38px,11vw,48px);line-height:1.3;text-wrap:balance}
.bxs-hint{margin-top:0;font-size:15px;line-height:1.6;color:var(--bk-ink-soft)}
.bxs-list{margin-top:4px;overflow-anchor:none}
.bx{--tone:var(--dark);--lid:color-mix(in srgb,var(--dark) 88%,var(--bk-surface));--in:color-mix(in srgb,var(--dark) 72%,var(--bk-ink))}
.bx[data-tone=blue]{--tone:var(--blue);--lid:color-mix(in srgb,var(--blue) 80%,var(--paper));--in:color-mix(in srgb,var(--blue) 82%,var(--bk-ink))}
.bx-end{position:relative;display:block;margin:0 16px;cursor:pointer;list-style:none;transform:translateX(var(--dx));transition:transform .45s cubic-bezier(.2,.8,.2,1);-webkit-tap-highlight-color:transparent}
.bx-end::-webkit-details-marker{display:none}
.bx-end:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px;z-index:3}
.bx-lid{position:relative;z-index:1;display:block;height:var(--lidh);margin:0 -3px;border-radius:2px;background:linear-gradient(to var(--side),var(--lid) calc(100% - var(--sw)),color-mix(in srgb,var(--lid) 84%,var(--bk-ink)) 0);box-shadow:inset 0 1px 0 rgb(255 255 255/.22),0 2px 3px rgb(0 0 0/.3);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.bx-body{display:flex;align-items:center;gap:12px;padding:var(--pad) 12px;background:linear-gradient(to var(--side),var(--tone) calc(100% - var(--sw)),color-mix(in srgb,var(--tone) 82%,var(--bk-ink)) 0)}
/* Card, not paint: light from above, a fine tooth, the lid's shadow. */
.bx-body,.bx-front{position:relative}
.bx-body::before,.bx-front::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(rgb(0 0 0/.3),transparent 7px),linear-gradient(rgb(255 255 255/.1),transparent 55%,rgb(0 0 0/.12)),${CARD_GRAIN}}
.bx-front::before{inset:18px 0 0}
.bx-body>*,.bx-front>*{position:relative}
.bx-body[data-side=left]{padding-left:calc(var(--sw) + 10px)}
.bx-body[data-side=right]{padding-right:calc(var(--sw) + 10px)}
.bx:last-child .bx-end::after{content:"";position:absolute;inset:auto 2% -7px;height:12px;z-index:-1;border-radius:50%;background:rgb(0 0 0/.42);filter:blur(6px)}
.bxs-list{isolation:isolate}
.bx-label{display:grid;flex:1;min-width:0;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:10px;padding:6px 10px 5px;border-radius:2px;background:var(--paper);color:var(--bk-ink)}
.bx-name{overflow:hidden;font-size:14px;font-weight:600;line-height:1.7;white-space:nowrap;text-overflow:ellipsis}
.bx-label .bx-row{grid-column:1/-1;margin-top:3px;padding-top:3px;border-top:1px solid color-mix(in srgb,var(--bk-ink) 26%,transparent)}
.bx-hole{flex:none;width:30px;height:12px;border-radius:6px;background:color-mix(in srgb,var(--tone) 42%,black);box-shadow:inset 0 3px 3px rgb(0 0 0/.45),0 1px 0 color-mix(in srgb,var(--tone) 74%,var(--paper))}
.bx-end:hover{transform:translateX(calc(var(--dx) + var(--pull)))}
/* With one box open the others settle under its weight. */
.bxs-list:has(.bx[open]){--lidh:13px;--pad:7px}
@media(max-width:1023px){
.bx[open]{margin-bottom:12px}
.bx[open]:not(:first-child){margin-top:14px}
.bx[open] .bx-end{display:none}
}
.bx-open{position:relative}
.bx-in{position:relative;display:block}
.bx-photo{position:relative;display:block;aspect-ratio:1/.62;overflow:hidden;margin:0 10px;border-radius:3px 3px 0 0;background:var(--in)}
/* The piece is wider than its box: it steps out over both ends of the lid. */
.bx-photo[data-cut]{overflow:visible;margin:0 -4px;background:none}
/* A cut-out's sole sits just above its lower edge: the lid covers the rest. */
.bx-photo[data-cut] img{transform:translateY(3.6%)}
.bx-front{position:relative;z-index:1;padding:26px 7px 7px;background:linear-gradient(var(--lid) 18px,color-mix(in srgb,var(--tone) 70%,black) 18px,var(--tone) 24px);border-radius:2px 2px 3px 3px;box-shadow:0 16px 16px -13px rgb(0 0 0/.5)}
.bx-tag{border-radius:2px;background:var(--paper);padding:12px 14px 14px}
.bx-tag h2{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;padding-bottom:.12em;font-family:var(--bk-font-display);font-size:24px;font-weight:700;line-height:1.45;text-wrap:balance}
.bx-price{font-size:28px;line-height:1.3}
.bx-top{display:flex;align-items:baseline;justify-content:space-between;gap:14px}
.bx-ruler{display:block;margin-top:6px;border-top:1.5px solid var(--bk-ink)}
.bx-ruler [data-box-sizes]{flex-wrap:wrap}
.bx-ruler [data-box-sizes]>*{flex:1 0 auto;min-width:34px;padding:8px 2px 4px;text-align:center;font-size:21px;font-weight:700;line-height:1.35}
.bx-ruler [data-box-sizes]>s{font-weight:400}
.bx-ruler+.bx-colours{padding:4px 0 0}
.bx-colours{display:flex;flex-wrap:wrap;gap:6px 14px;padding:9px 0;font-size:14px;font-weight:600;line-height:1.6}
.bx-colours>span{display:inline-flex;align-items:center;gap:7px}
.bx-colours i{width:18px;height:18px;border-radius:2px;box-shadow:inset 0 0 0 1px rgb(0 0 0/.2)}
.bx-cta{display:flex;min-height:50px;margin-top:12px;align-items:center;justify-content:center;gap:8px;border-radius:3px;background:var(--bk-primary);color:var(--bk-on-primary);font-family:var(--bk-font-display);font-size:18px;font-weight:600;transition:background-color .15s}
.bx-cta:hover{background:var(--bk-primary-hover)}
.bx-cta:focus-visible,.bx-in:focus-visible{outline:3px solid var(--bk-ink);outline-offset:2px}
.bx[open] .bx-in{animation:bx-land .55s cubic-bezier(.3,1.25,.5,1) both}
.bx[open] .bx-tag{animation:bx-rise-small .5s .08s cubic-bezier(.2,.8,.2,1) both}
@keyframes bx-land{from{transform:translateY(-34px)}}
@keyframes bx-rise-small{from{transform:translateY(-10px)}}
@media(max-width:1023px){@supports(interpolate-size:allow-keywords){
.bxs{interpolate-size:allow-keywords}
.bx::details-content{block-size:0;overflow:clip}
.bx[open]::details-content{block-size:auto;overflow:visible;transition:block-size .45s cubic-bezier(.2,.8,.2,1)}
}}
@media(min-width:640px) and (max-width:1023px){
.bxs-in{max-width:40rem}
}
@media(min-width:1024px){
/* The opening is one drawing: on a bigger screen all of it grows, by --u. */
.bxs{--above:8.75rem;--room:var(--look-room,72rem);--u:clamp(1rem,min(var(--room)/72,(100svh - 11rem)/41),1.5rem);--front:calc(var(--u)*9.5);--most:calc(var(--room)*.64);padding:36px 32px 64px}
.bxs-in{display:grid;grid-template-columns:calc(var(--u)*21) minmax(0,1fr);column-gap:4rem;align-content:space-between;row-gap:1.5rem;min-height:clamp(26rem,calc(100svh - var(--above) - 2.25rem),var(--most))}
.bxs-head{grid-column:1/-1;grid-row:1}
.bxs h1{font-size:clamp(60px,5.6vw,${u(84)});line-height:1.15}
.bxs-hint{margin-top:2px;font-size:${u(18)}}
.bxs-list{grid-column:1;grid-row:2;align-self:end;margin:0}
.bxs-list,.bxs-list:has(.bx[open]){--lidh:${u(17)};--pad:${u(10)}}
.bxs[data-count=many] .bxs-list{--lidh:${u(13)};--pad:${u(7)}}
.bx-end{margin:0}
.bx-label{padding:${u(6)} ${u(10)} ${u(5)}}
.bx-name{font-size:${u(15)}}
.bx-cost{font-size:${u(18)}}
.bx-label .bx-row{font-size:${u(12.5)}}
.bx-label .bx-row[data-box-sizes]{font-size:${u(14)}}
.bx-hole{width:${u(30)};height:${u(12)}}
.bx[open] .bx-end{z-index:2;transform:translateX(var(--out))}
/* On the tower's floor, or at the foot of the first screen when the tower
   is taller than that. The photo takes the height the screen leaves it. */
.bx-open{position:absolute;inset-block-end:max(0px,calc(100% - 100svh + var(--above) + 1rem));inset-inline-end:0;width:calc(100% - var(--u)*21 - 4rem)}
.bx-photo,.bx-photo[data-cut]{width:min(100%,var(--most),max(20rem,calc((100svh - var(--above) - var(--front) - var(--u)*8.5)/.62)));margin:0 auto;aspect-ratio:1/.62}
.bx-front{padding:${u(32)} 9px 9px;background:linear-gradient(var(--lid) ${u(22)},color-mix(in srgb,var(--tone) 70%,black) ${u(22)},var(--tone) ${u(29)})}
.bx-tag{display:grid;grid-template-columns:minmax(0,1fr) fit-content(52%) auto;align-items:center;gap:6px 28px;padding:${u(14)} ${u(22)}}
.bx-top{flex-direction:column;gap:0}
.bx-tag h2{font-size:${u(25)}}
.bx-price{font-size:${u(32)}}
.bx-ruler{margin:0;border:0}
.bx-ruler [data-box-sizes]{gap:0 ${u(14)}}
.bx-ruler [data-box-sizes]>*{flex:none;min-width:0;padding:4px 0;font-size:${u(24)}}
.bx-ruler+.bx-colours{display:none}
.bx-colours{font-size:${u(16)}}
.bx-cta{margin:0;padding:0 ${u(26)};min-height:${u(54)};font-size:${u(18)}}
/* A few boxes make a low tower: the title stands over it, and the photo has
   the whole height beside them. */
.bxs[data-count=few] .bxs-head{grid-column:1;margin-inline-end:-3rem}
.bxs[data-count=few] .bx-photo{width:min(100%,var(--most),max(20rem,calc((100svh - var(--above) - var(--front) - 1.5rem)/.62)))}
}
/* A small laptop: name, sizes and button share a narrower label. */
@media(min-width:1024px) and (max-width:1199px){
.bx-tag{grid-template-columns:minmax(7.5rem,1fr) fit-content(36%) auto;column-gap:18px;padding-inline:16px}
.bx-tag h2{font-size:22px}
.bx-ruler [data-box-sizes]{gap:0 10px}
.bx-ruler [data-box-sizes]>*{font-size:18px}
.bx-cta{padding:0 16px}
}
/* A short laptop window: the title moves over the open box, so the tower
   has the full height and the button is on the first screen. */
@media(min-width:1024px) and (max-height:830px){
.bxs{--above:7.75rem;--front:7.75rem;padding-block:20px 48px}
.bxs h1{font-size:clamp(52px,9.5svh,76px)}
.bxs-hint{margin-top:0;font-size:16px}
.bxs .bxs-list{--lidh:13px;--pad:7px}
.bx-front{padding:27px 8px 8px}
.bx-tag{padding-block:7px}
.bx-tag h2{font-size:22px}
.bx-price{font-size:28px}
.bx-cta{min-height:50px}
.bxs:not([data-count=few]) .bxs-in{row-gap:0}
.bxs:not([data-count=few]) .bxs-head{grid-column:2}
.bxs:not([data-count=few]) .bxs-list{grid-row:1/span 2}
.bxs:not([data-count=few]) .bx-photo{width:min(100%,var(--most),max(18rem,calc((100svh - var(--above) - var(--front) - 11svh - 4.75rem)/.62)))}
.bxs:not([data-count=few]) .bx-photo[data-cut]{width:min(100%,var(--most),calc((100svh - var(--above) - var(--front) - 3.25rem)/.62));margin-inline:auto 2%}
}
[data-bk-motion=reduce] .bxs :is(*,*::before){animation:none!important;transition:none!important}
@media(prefers-reduced-motion:reduce){.bxs *,.bxs *::before{animation:none!important;transition:none!important}.bx-end:hover{transform:translateX(var(--dx))}}
`;
