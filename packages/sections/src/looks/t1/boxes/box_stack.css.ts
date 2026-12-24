// The opening stack, drawn flat: a lid edge, a front, one side face, one
// contact shadow. A string (never in a client file) hoisted once per page.
//
// The summary is the box end. On a phone the open box takes the full width:
// its end hides and only the lid stays, lifted over the photo. From 1024px
// the end stays in the stack, pulled out, and the contents stand beside the
// tower on the same floor. Only summaries and lids are transformed, so the
// contents can be placed against the whole section.

export const BOX_STACK_CSS = `
.bxs{--dark:var(--bk-primary);--blue:var(--bk-accent);--paper:var(--bk-surface-alt);--lidh:20px;--pad:9px;padding:14px 16px 40px;color:var(--bk-ink);overflow:clip}
.bxs-in{position:relative;max-width:72rem;margin:0 auto}
.bxs-rtl{direction:rtl}
.bxs h1{font-family:var(--bk-font-display);font-weight:700;font-size:clamp(38px,11vw,48px);line-height:1.08;text-wrap:balance}
.bxs-hint{margin-top:4px;font-size:15px;line-height:1.6;color:var(--bk-ink-soft)}
.bxs-list{margin-top:16px;overflow-anchor:none}
.bx{--tone:var(--dark);--lid:color-mix(in srgb,var(--dark) 88%,var(--bk-surface));--in:color-mix(in srgb,var(--dark) 72%,var(--bk-ink))}
.bx[data-tone=blue]{--tone:var(--blue);--lid:color-mix(in srgb,var(--blue) 80%,var(--paper));--in:color-mix(in srgb,var(--blue) 82%,var(--bk-ink))}
.bx-end{position:relative;display:block;margin:0 16px;cursor:pointer;list-style:none;transform:translateX(var(--dx));transition:transform .45s cubic-bezier(.2,.8,.2,1);-webkit-tap-highlight-color:transparent}
.bx-end::-webkit-details-marker{display:none}
.bx-end:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px;z-index:3}
.bx-lid{position:relative;z-index:1;display:block;height:var(--lidh);margin:0 -3px;border-radius:2px;background:linear-gradient(to var(--side),var(--lid) calc(100% - var(--sw)),color-mix(in srgb,var(--lid) 84%,var(--bk-ink)) 0);box-shadow:0 2px 3px rgb(0 0 0/.3);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.bx-body{display:flex;align-items:center;gap:12px;padding:var(--pad) 12px;background:linear-gradient(to var(--side),var(--tone) calc(100% - var(--sw)),color-mix(in srgb,var(--tone) 82%,var(--bk-ink)) 0)}
.bx-body[data-side=left]{padding-left:calc(var(--sw) + 10px)}
.bx-body[data-side=right]{padding-right:calc(var(--sw) + 10px)}
.bx:last-child .bx-end::after{content:"";position:absolute;inset:auto 2% -7px;height:12px;z-index:-1;border-radius:50%;background:rgb(0 0 0/.42);filter:blur(6px)}
.bxs-list{isolation:isolate}
.bx-label{display:grid;flex:1;min-width:0;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:10px;padding:6px 10px 5px;border-radius:2px;background:var(--paper);color:var(--bk-ink)}
.bx-name{overflow:hidden;font-size:14px;font-weight:600;line-height:1.5;white-space:nowrap;text-overflow:ellipsis}
.bx-label .bx-row{grid-column:1/-1;margin-top:3px;padding-top:3px;border-top:1px solid color-mix(in srgb,var(--bk-ink) 26%,transparent)}
.bx-hole{flex:none;width:26px;height:26px;border-radius:50%;background:color-mix(in srgb,var(--tone) 38%,black);box-shadow:inset 0 3px 3px rgb(0 0 0/.4),0 1px 0 color-mix(in srgb,var(--tone) 80%,var(--paper))}
.bx-end:hover{transform:translateX(calc(var(--dx) + var(--pull)))}
/* With one box open the others settle under its weight. */
.bxs-list:has(.bx[open]){--lidh:12px;--pad:6px}
@media(max-width:1023px){
.bx[open]{margin-bottom:10px}
.bx[open]:not(:first-child){margin-top:26px}
.bx[open] .bx-body{display:none}
.bx[open] .bx-end{z-index:2;margin:0;transform:none}
.bx[open] .bx-lid{height:32px;margin:0;transform-origin:var(--hinge) 100%;transform:rotate(var(--tilt));box-shadow:0 7px 10px -3px rgb(0 0 0/.38);animation:bx-lift .55s cubic-bezier(.2,.9,.25,1.1)}
.bx[open]:first-child{padding-top:14px}
}
.bx-open{position:relative}
.bx-tissue{position:absolute;z-index:1;inset:-7px 14px auto;height:30px;background:var(--paper);clip-path:polygon(0 20%,7% 0,15% 34%,24% 8%,38% 60%,47% 22%,61% 78%,70% 30%,82% 88%,90% 40%,100% 72%,97% 0,3% 0)}
.bx-in{position:relative;display:block;padding:10px 10px 0;background:var(--tone)}
.bx-photo{position:relative;display:block;aspect-ratio:1/.92;overflow:hidden;background:var(--in)}
.bx-photo::after{content:"";position:absolute;inset:0;box-shadow:inset 0 12px 14px -10px rgb(0 0 0/.55);pointer-events:none}
.bx-front{padding:10px;background:var(--tone);border-radius:0 0 3px 3px;box-shadow:0 14px 14px -12px rgb(0 0 0/.55)}
.bx-tag{border-radius:2px;background:var(--paper);padding:14px 14px 12px}
.bx-tag h2{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:3;font-family:var(--bk-font-display);font-size:23px;font-weight:700;line-height:1.25;text-wrap:balance}
.bx-top{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.bx-ruler{display:block;margin-top:10px;border-top:1.5px solid var(--bk-ink);border-bottom:1.5px solid var(--bk-ink)}
.bx-ruler [data-box-sizes]{flex-wrap:wrap}
.bx-ruler [data-box-sizes]>*{flex:1 0 auto;min-width:34px;padding:7px 2px 5px;text-align:center;font-size:21px;font-weight:700;line-height:1.35}
.bx-ruler [data-box-sizes]>s{font-weight:400}
.bx-ruler+.bx-colours{padding:9px 0 0}
.bx-colours{display:flex;flex-wrap:wrap;gap:6px 14px;padding:9px 0;font-size:14px;font-weight:600}
.bx-colours>span{display:inline-flex;align-items:center;gap:7px}
.bx-colours i{width:18px;height:18px;border-radius:2px;box-shadow:inset 0 0 0 1px rgb(0 0 0/.2)}
.bx-cta{display:flex;min-height:50px;margin-top:12px;align-items:center;justify-content:center;gap:8px;border-radius:3px;background:var(--bk-primary);color:var(--bk-on-primary);font-family:var(--bk-font-display);font-size:18px;font-weight:600;transition:background-color .15s}
.bx-cta:hover{background:var(--bk-primary-hover)}
.bx-cta:focus-visible,.bx-in:focus-visible{outline:3px solid var(--bk-ink);outline-offset:2px}
.bx[open] .bx-photo img{animation:bx-rise .6s cubic-bezier(.2,.8,.2,1) both}
.bx[open] .bx-tag{animation:bx-rise-small .5s .08s cubic-bezier(.2,.8,.2,1) both}
@keyframes bx-lift{from{transform:none}}
@keyframes bx-rise{from{transform:translateY(16%) scale(.94)}}
@keyframes bx-rise-small{from{transform:translateY(-14px)}}
@keyframes bx-out{from{transform:translateX(calc(var(--out)*-1))}}
@media(max-width:1023px){@supports(interpolate-size:allow-keywords){
.bxs{interpolate-size:allow-keywords}
.bx::details-content{block-size:0;overflow:clip}
.bx[open]::details-content{block-size:auto;overflow:visible;transition:block-size .45s cubic-bezier(.2,.8,.2,1)}
}}
@media(min-width:640px) and (max-width:1023px){
.bxs-in{max-width:44rem}
.bx-open{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);background:var(--tone);border-radius:0 0 3px 3px}
.bx-in{padding:10px 0 10px 10px}
.bxs-rtl .bx-in{padding:10px 10px 10px 0}
.bx-front{display:flex}
.bx-tag{display:flex;flex:1;flex-direction:column}
.bx-top{flex-direction:column;gap:6px}
.bx-ruler [data-box-sizes]{display:grid;grid-template-columns:repeat(3,1fr)}
.bx-cta{margin-top:auto}
}
@media(min-width:1024px){
.bxs{padding:44px 32px 72px}
.bxs-in{display:grid;grid-template-columns:22rem minmax(0,1fr);column-gap:3.5rem;min-height:43.5rem}
.bxs-head{grid-column:2;grid-row:1}
.bxs h1{font-size:clamp(60px,5.6vw,84px);line-height:1}
.bxs-hint{margin-top:10px;font-size:18px}
.bxs-list{grid-column:1;grid-row:1;align-self:end;margin:0;--lidh:20px;--pad:13px}
.bxs-list:has(.bx[open]){--lidh:16px;--pad:9px}
.bxs[data-count=few] .bxs-list{--lidh:30px;--pad:22px}
.bxs[data-count=many] .bxs-list:has(.bx[open]){--lidh:11px;--pad:5px}
.bxs[data-count=few] .bxs-head{grid-column:1/-1}
.bx-end{margin:0}
.bx-name{font-size:15px}
.bx-hole{width:30px;height:30px}
.bx[open] .bx-end{z-index:2;transform:translateX(var(--out))}
.bx[open] .bx-lid{transform-origin:var(--hinge) 100%;transform:rotate(var(--tilt))}
.bx-open{position:absolute;inset-block-end:0;inset-inline-end:0;width:calc(100% - 25.5rem);display:grid;grid-template-columns:minmax(0,1fr) 17rem;background:var(--tone);border-radius:3px;box-shadow:0 20px 18px -16px rgb(0 0 0/.55);animation:bx-out .5s cubic-bezier(.2,.8,.2,1)}
.bx-open::before{content:"";position:absolute;z-index:2;inset:-30px -4px auto;height:34px;border-radius:2px;background:var(--lid);box-shadow:0 7px 10px -3px rgb(0 0 0/.38);transform-origin:var(--hinge) 100%;transform:rotate(calc(var(--tilt)*.55));animation:bx-lift .55s cubic-bezier(.2,.9,.25,1.1)}
.bx-tissue{inset:-7px 30px auto;height:26px}
.bx-in{padding:14px;padding-inline-end:0}
.bx-front{display:flex;padding:14px;box-shadow:none}
.bx-tag{display:flex;flex:1;flex-direction:column;padding:26px 18px 18px}
.bx-photo{aspect-ratio:1}
.bx-top{flex-direction:column;gap:8px}
.bx-tag h2{font-size:30px;line-height:1.2}
.bx-ruler{margin-top:22px}
.bx-ruler [data-box-sizes]{display:grid;grid-template-columns:repeat(3,1fr)}
.bx-ruler [data-box-sizes]>*{padding:7px 4px 5px;font-size:27px}
.bx-colours{flex-direction:column;font-size:16px}
.bx-cta{margin-top:auto}
}
/* A tower taller than the screen: the open box hangs under the title
   instead of standing on a floor the shopper has not reached yet. */
@media(min-width:1024px){.bxs[data-count=many] .bx-open{inset-block:15.5rem auto}}
@media(min-width:1024px) and (max-height:820px){.bxs:not([data-count=few]) .bx-open{inset-block:12.5rem auto}}
[data-bk-motion=reduce] .bxs :is(*,*::before){animation:none!important;transition:none!important}
@media(prefers-reduced-motion:reduce){.bxs *,.bxs *::before{animation:none!important;transition:none!important}.bx-end:hover{transform:translateX(var(--dx))}}
`;
