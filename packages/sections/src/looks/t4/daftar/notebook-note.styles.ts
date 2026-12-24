import { TAPE_CSS } from "./styles";

export const NOTE_CSS = `${TAPE_CSS}
.t4nn{--r:2.35rem;position:relative;background:repeating-linear-gradient(transparent 0 calc(var(--r) - 1px),color-mix(in srgb,var(--bk-primary) 26%,var(--bk-surface)) calc(var(--r) - 1px) var(--r)),var(--bk-surface);color:var(--bk-ink);padding-block:calc(var(--r)*2) var(--r);overflow:hidden}
.t4nn::before{content:"";position:absolute;inset-block:0;inset-inline-start:3.4rem;width:3px;border-inline:1px solid var(--bk-secondary)}
.t4nn-in{position:relative;max-width:70rem;margin-inline:auto;padding-inline:4.4rem 1rem}
.t4nn-photo{position:relative;height:calc(var(--r)*8);margin-bottom:calc(var(--r)*1);rotate:1.6deg;max-width:24rem;border:.5rem solid var(--bk-surface);box-shadow:0 0 0 1px var(--bk-surface-alt),0 1.1rem 1.6rem -.9rem color-mix(in srgb,var(--bk-ink) 60%,transparent)}
.t4nn-photo .t4n-tape{top:-1.3rem;left:50%;translate:-50% 0;rotate:-4deg}
.t4nn h2{font-family:var(--bk-font-display);font-weight:800;font-size:clamp(2.2rem,10vw,3.6rem);line-height:calc(var(--r)*2);margin-bottom:var(--r);text-wrap:balance}
.t4nn-body{font-size:1.0625rem;font-weight:500;line-height:var(--r);translate:0 .35rem;max-width:36rem}
.t4nn ol{counter-reset:n}
.t4nn li{position:relative;counter-increment:n;margin-bottom:var(--r)}
.t4nn li::before{content:counter(n);position:absolute;inset-inline-end:calc(100% + 1.9rem);top:0;font-family:var(--bk-font-display);font-weight:800;font-size:1.8rem;line-height:var(--r);color:var(--bk-secondary);translate:0 .25rem}
.t4nn li b{display:block;font-family:var(--bk-font-display);font-weight:700;font-size:1.35rem;line-height:var(--r);translate:0 .3rem}
.t4nn li p{line-height:var(--r);translate:0 .35rem}
.t4nn-go{display:inline-flex;align-items:center;height:calc(var(--r)*1.4);margin-top:var(--r);padding-inline:1.4rem;background:var(--bk-primary);color:var(--bk-on-primary);font-family:var(--bk-font-display);font-weight:700;font-size:1.1rem;border-radius:.3rem}
@media (min-width:900px){.t4nn{--r:2.75rem}.t4nn::before{inset-inline-start:max(5rem,calc((100% - 70rem)/2 + 1rem))}.t4nn-in{padding-inline:max(7rem,2.6rem) 2.5rem}.t4nn-in:has(.t4nn-photo){display:grid;grid-template-columns:1fr 25rem;gap:0 4rem}.t4nn-photo{order:2;height:calc(var(--r)*11);max-width:none;margin:0;width:25rem}.t4nn-body{font-size:1.3rem}.t4nn li b{font-size:1.75rem}.t4nn li::before{font-size:2.3rem;inset-inline-end:calc(100% + 2.6rem)}}
`;
