import { SATIN } from "./styles";

export const WARDA_STORY_CSS = `
.t4w-st{margin-top:2.5rem;padding:3.5rem 0 3.75rem;background:var(--bk-secondary);color:var(--bk-on-secondary);text-align:center;overflow:hidden}
.t4w-st>:not(.t4w-st-rail){padding-inline:1.25rem;max-width:58rem;margin-inline:auto}
.t4w-st h2{font-weight:600;font-size:1.0625rem;margin-bottom:.75rem}
.t4w-st-lead{font-family:var(--bk-font-display);font-weight:700;font-size:clamp(1.8rem,8vw,4rem);line-height:1.75;color:var(--bk-surface);text-wrap:balance}
.t4w-st-rail{position:relative;margin-top:2.75rem}
.t4w-st-rail::before{content:"";position:absolute;inset-inline:0;top:0;height:1.9rem;background:${SATIN}}
.t4w-st ul{position:relative;display:flex;flex-wrap:wrap;justify-content:center;gap:0 1rem;padding:0 1.25rem}
.t4w-st li{position:relative;width:min(10.5rem,44%);margin-top:3.6rem;padding:2.1rem .9rem 1.25rem;color:var(--bk-ink);line-height:1.7;transform-origin:50% -2.4rem;rotate:-2.5deg}
.t4w-st li:nth-child(even){--cord:4.3rem;rotate:2deg;margin-top:5rem}
.t4w-st li::after{content:"";position:absolute;z-index:-1;inset:0;background:radial-gradient(circle at 50% 1.05rem,transparent .34rem,var(--bk-surface-alt) .37rem);clip-path:polygon(24% 0,76% 0,100% 1.4rem,100% 100%,0 100%,0 1.4rem)}
.t4w-st li::before{content:"";position:absolute;left:calc(50% - .3rem);bottom:calc(100% - 1.2rem);width:.6rem;height:var(--cord,2.9rem);border:1.5px solid var(--bk-surface-alt);border-block-start:0;border-radius:0 0 .3rem .3rem;opacity:.85}
.t4w-st li b{display:block;font-family:var(--bk-font-display);font-weight:700;font-size:1.35rem;line-height:1.55;color:var(--bk-primary)}
.t4w-st .t4st-more{display:grid;gap:1rem;margin-top:2.25rem;line-height:2;font-size:1.0625rem}
.t4w-st dl{display:grid;gap:.5rem}
.t4w-st dl>div{display:flex;justify-content:center;gap:.75rem}
.t4w-st dt{font-weight:700;color:var(--bk-surface)}
@media (min-width:900px){.t4w-st{margin-top:5rem;padding-block:6.5rem}.t4w-st-rail{margin-top:4rem}.t4w-st ul{gap:0 2.5rem}.t4w-st li{width:14rem;padding:2.75rem 1.25rem 1.6rem}.t4w-st li b{font-size:1.7rem}}
`;
