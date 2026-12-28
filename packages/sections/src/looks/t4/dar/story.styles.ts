export const DAR_STORY_CSS = `
.t4d-st{--rule:color-mix(in srgb,var(--bk-words-on-accent) 32%,transparent);display:grid;gap:2.75rem;margin-top:2.5rem;padding:3.75rem 1.25rem 4.25rem;background:var(--bk-accent);color:var(--bk-words-on-accent)}
.t4d-st h2{font-weight:500;font-size:1.0625rem;line-height:1.7;margin-bottom:-1.75rem}
.t4d-st-lead{font-family:var(--bk-font-display);font-weight:700;font-size:clamp(2.1rem,9.4vw,4.75rem);line-height:1.3;text-wrap:pretty}
.t4d-st-side{display:grid;gap:2rem;align-content:start}
.t4d-st li{display:grid;grid-template-columns:minmax(7rem,1fr) 1.6fr;gap:.25rem 1.25rem;padding-block:1.1rem;border-top:1px solid var(--rule);line-height:1.75}
.t4d-st li:last-child{border-bottom:1px solid var(--rule)}
.t4d-st li b{font-weight:600}
.t4d-st-shot{position:relative;grid-column:1/-1;aspect-ratio:4/3;margin-bottom:.6rem}
.t4d-st .t4st-more{display:grid;gap:1rem;line-height:1.9;font-size:1.0625rem}
.t4d-st dl>div{display:grid;grid-template-columns:minmax(7rem,1fr) 1.6fr;gap:1.25rem;padding-block:1.1rem;border-top:1px solid var(--rule)}
.t4d-st dl>div:last-child{border-bottom:1px solid var(--rule)}
.t4d-st ul+.t4st-more>dl:first-child{margin-top:-2rem}
.t4d-st ul+.t4st-more>dl:first-child>div:first-child{border-top:0}
.t4d-st dt{font-weight:600}
.t4d-st dd{font-variant-numeric:tabular-nums}
@media (min-width:900px){.t4d-st{grid-template-columns:1.45fr 1fr;gap:3rem 6rem;padding:7.5rem 2.5rem;margin-top:5rem;align-items:end}.t4d-st h2{grid-column:1/-1}.t4d-st-side:only-child{grid-column:1/-1;max-width:46rem}}
`;
