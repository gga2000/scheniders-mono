import { INK, PAPER } from "./tones";

// The corner is folded where the lines end, so it never lies on their start.
export const DAFTAR_STORY_CSS = `
.t4n-st{padding:3rem 1.1rem 1rem}
.t4n-st-in{--fold:3.5rem;position:relative;max-width:80rem;margin-inline:auto;padding:2.25rem 1.5rem var(--fold);background:${PAPER};color:${INK};clip-path:polygon(0 0,100% 0,100% calc(100% - var(--fold)),calc(100% - var(--fold)) 100%,0 100%)}
.t4n-st-in::after{content:"";position:absolute;right:0;bottom:0;width:var(--fold);height:var(--fold);background:var(--bk-primary);clip-path:polygon(0 0,100% 0,0 100%)}
.t4n-st-rtl{direction:rtl}
.t4n-st-rtl>.t4n-st-in{clip-path:polygon(0 0,100% 0,100% 100%,var(--fold) 100%,0 calc(100% - var(--fold)))}
.t4n-st-rtl>.t4n-st-in::after{right:auto;left:0;clip-path:polygon(0 0,100% 0,100% 100%)}
.t4n-st h2{font-family:var(--bk-font-display);font-weight:900;font-size:1.35rem;line-height:1.5}
.t4n-st-lead{font-family:var(--bk-font-display);font-weight:800;font-size:clamp(1.75rem,7.6vw,3.5rem);line-height:1.5;text-wrap:pretty}
.t4n-st-in>dl{margin-top:1.75rem;display:grid;gap:1.25rem}
.t4n-st-in>dl>div{line-height:1.75}
.t4n-st-in>dl dt{font-family:var(--bk-font-display);font-weight:900;font-size:1.35rem}
.t4n-st .t4st-more{display:grid;gap:.75rem;margin-top:1.25rem;font-size:1.0625rem;line-height:1.9;max-width:42rem}
.t4n-st .t4st-more dl>div{display:flex;align-items:baseline;gap:.5rem;line-height:2.2}
@media (min-width:900px){.t4n-st{padding:6rem 2.25rem 1rem}.t4n-st-in{--fold:7rem;padding:5rem 5rem var(--fold)}.t4n-st-lead{max-width:22em}.t4n-st-in>dl{grid-template-columns:repeat(3,1fr);gap:3rem;margin-top:3rem}}
`;
