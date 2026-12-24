import { TAPE_CSS } from "./styles";

export const DAFTAR_STORY_CSS = `${TAPE_CSS}
.t4n-st{--r:2.6rem;position:relative;margin-top:2.5rem;padding-block:calc(var(--r)*1);background:repeating-linear-gradient(transparent 0 calc(var(--r) - 1px),color-mix(in srgb,var(--bk-primary) 26%,var(--bk-surface)) calc(var(--r) - 1px) var(--r)),var(--bk-surface);color:var(--bk-ink);overflow:hidden}
.t4n-st::before{content:"";position:absolute;inset-block:0;inset-inline-start:2.6rem;width:3px;border-inline:1px solid var(--bk-secondary)}
.t4n-st-in{position:relative;max-width:70rem;margin-inline:auto;padding-inline:3.6rem 1rem}
.t4n-st h2{font-family:var(--bk-font-display);font-weight:800;font-size:1.35rem;line-height:var(--r);translate:0 .3rem;color:var(--bk-secondary)}
.t4n-st-lead{font-family:var(--bk-font-display);font-weight:700;font-size:clamp(1.4rem,6vw,1.75rem);line-height:var(--r);translate:0 .35rem;text-wrap:pretty}
.t4n-st .t4st-more>p{line-height:var(--r);translate:0 .35rem;font-size:1.0625rem;font-weight:500}
.t4n-st dl>div{display:flex;gap:.75rem;line-height:var(--r);translate:0 .35rem}
.t4n-st dt{font-weight:700}
.t4n-st ul{display:flex;flex-wrap:wrap;gap:1.75rem 1rem;margin-top:calc(var(--r)*1);padding-bottom:.75rem}
.t4n-st li{position:relative;flex:1 1 9rem;max-width:17rem;padding:1.5rem 1rem 1.25rem;background:var(--bk-accent);color:var(--bk-on-accent);line-height:1.7;box-shadow:0 1rem 1.2rem -.9rem color-mix(in srgb,var(--bk-ink) 60%,transparent);rotate:-1.6deg}
.t4n-st li:nth-child(even){rotate:1.4deg}
.t4n-st li .t4n-tape{top:-.8rem;left:50%;translate:-50% 0;rotate:-3deg;background:color-mix(in srgb,var(--bk-primary) 78%,transparent)}
.t4n-st li:nth-child(even) .t4n-tape{background:color-mix(in srgb,var(--bk-secondary) 82%,transparent)}
.t4n-st li b{display:block;font-family:var(--bk-font-display);font-weight:800;font-size:1.3rem;line-height:1.4;margin-bottom:.2rem}
@media (min-width:900px){.t4n-st{--r:3.6rem;margin-top:5rem;padding-block:calc(var(--r)*1)}.t4n-st::before{inset-inline-start:max(5rem,calc((100% - 70rem)/2 + 1rem))}.t4n-st-in{padding-inline:max(7rem,2.6rem) 2.5rem}.t4n-st-in:has(>ul){display:grid;grid-template-columns:1fr 19rem;gap:4rem}.t4n-st ul{display:grid;align-content:start;margin-top:.5rem}.t4n-st-lead{font-size:2.35rem}.t4n-st h2{font-size:1.75rem}.t4n-st .t4st-more>p{font-size:1.2rem}}
`;
