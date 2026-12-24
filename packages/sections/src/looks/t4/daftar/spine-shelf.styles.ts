export const SPINE_CSS = `
.t4ss{color:var(--bk-ink);padding-top:2rem;overflow:hidden}
.t4ss>h1{font-family:var(--bk-font-display);font-weight:800;font-size:clamp(3.1rem,15vw,8rem);line-height:1.12;padding-inline:1rem;text-wrap:balance}
.t4ss>p{padding-inline:1rem;margin-top:.5rem;font-size:1.0625rem;line-height:1.7}
.t4ss-row{--h:21.5rem;display:flex;align-items:flex-end;overflow-x:auto;scrollbar-width:none;padding:1.75rem 1rem 0;border-bottom:.8rem solid var(--bk-ink);scroll-behavior:smooth}
.t4ss-row::-webkit-scrollbar{display:none}
.t4ss-book{position:relative;flex:none;width:3.35rem;height:calc(var(--h)*var(--k));background:var(--c);color:var(--o);overflow:hidden;transition:width .6s cubic-bezier(.2,.8,.2,1),height .6s cubic-bezier(.2,.8,.2,1),margin .6s cubic-bezier(.2,.8,.2,1);box-shadow:inset -3px 0 5px -2px rgb(0 0 0/.3),inset 3px 0 4px -3px rgb(255 255 255/.5)}
.t4ss-book:nth-child(6n+1){--c:var(--bk-primary);--o:var(--bk-on-primary);--k:1}
.t4ss-book:nth-child(6n+2){--c:var(--bk-accent);--o:var(--bk-on-accent);--k:.86}
.t4ss-book:nth-child(6n+3){--c:var(--bk-secondary);--o:var(--bk-on-secondary);--k:.94}
.t4ss-book:nth-child(6n+4){--c:color-mix(in srgb,var(--bk-primary) 24%,var(--bk-surface));--o:var(--bk-ink);--k:.8}
.t4ss-book:nth-child(6n+5){--c:var(--bk-ink);--o:var(--bk-surface);--k:.97}
.t4ss-book:nth-child(6n){--c:color-mix(in srgb,var(--bk-accent) 45%,var(--bk-surface));--o:var(--bk-ink);--k:.89}
.t4ss-book>button{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;writing-mode:vertical-rl;padding:1.6rem 0;font-family:var(--bk-font-display);font-weight:700;font-size:1.15rem;line-height:1.3;white-space:nowrap;overflow:hidden}
.t4ss-book>button span{width:3.35rem;display:grid;place-items:center;overflow:hidden;text-overflow:ellipsis}
.t4ss-book>button::before,.t4ss-book>button::after{content:"";position:absolute;inset-inline:0;left:0;right:0;height:3px;background:currentColor;opacity:.55}
.t4ss-book>button::before{top:.7rem}
.t4ss-book>button::after{bottom:.7rem}
.t4ss-book>button:focus-visible{outline:3px solid currentColor;outline-offset:-.5rem}
.t4ss-book[data-open]{width:15.5rem;height:calc(var(--h)*.97);margin-inline:.5rem;background:var(--bk-surface);box-shadow:0 0 0 1px var(--bk-surface-alt),0 1rem 1.6rem -.7rem color-mix(in srgb,var(--bk-ink) 55%,transparent)}
.t4ss-book[data-open]>button{display:none}
.t4ss-cover{position:absolute;inset:0;animation:t4ss-in .5s ease}
.t4ss-pick{display:flex;align-items:center;gap:1rem;padding:1.1rem 1rem 0;min-height:6rem}
.t4ss-pick h2{font-family:var(--bk-font-display);font-weight:700;font-size:1.45rem;line-height:1.4}
.t4ss-pick [data-t4-price]{font-weight:700;font-size:1.15rem}
.t4ss-pick s{margin-inline-start:.5rem;font-weight:500;font-size:.85em}
.t4ss-pick a{margin-inline-start:auto;flex:none;display:inline-flex;align-items:center;min-height:3.1rem;padding-inline:1.4rem;background:var(--bk-secondary);color:var(--bk-on-secondary);font-family:var(--bk-font-display);font-weight:700;font-size:1.1rem;border-radius:.3rem}
.t4ss-pick a:hover{background:color-mix(in srgb,var(--bk-ink) 22%,var(--bk-secondary))}
@keyframes t4ss-in{from{opacity:0}}
@media (min-width:900px){.t4ss{padding-top:3.5rem}.t4ss>h1,.t4ss>p,.t4ss-pick{padding-inline:max(2.5rem,calc((100% - 76rem)/2))}.t4ss>p{font-size:1.25rem}.t4ss-row{--h:29rem;justify-content:safe center;padding-inline:2.5rem;border-bottom-width:1.1rem}.t4ss-book{width:6rem}.t4ss-book>button{font-size:1.6rem}.t4ss-book>button span{width:6rem}.t4ss-book>button:hover{translate:0 -.5rem}.t4ss-book[data-open]{width:21rem;margin-inline:1rem}.t4ss-pick{padding-top:1.75rem}.t4ss-pick h2{font-size:2rem}}
@media (prefers-reduced-motion:reduce){.t4ss-book{transition:none}.t4ss-cover{animation:none}.t4ss-row{scroll-behavior:auto}}
`;
