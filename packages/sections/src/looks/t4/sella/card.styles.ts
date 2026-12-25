/** One thing from the shop: its photo as a rounded tile with the add button
 *  on it, the name and a large price under it. The same card everywhere. */
export const SELLA_CARD_CSS = `
.t4m-card{container-type:inline-size;position:relative;display:flex;flex-direction:column;height:100%}
.t4m-shot{position:relative;aspect-ratio:1;border-radius:1.35rem;overflow:hidden;background:var(--bk-surface-alt);--bk-letter:color-mix(in srgb,var(--bk-accent) 60%,transparent)}
.t4m-shot img{transition:transform .5s cubic-bezier(.2,.8,.2,1)}
.t4m-card:hover .t4m-shot img{transform:scale(1.045)}
.t4m-card h3{font-weight:500;font-size:1rem;line-height:1.5;margin-top:.7rem;padding-inline:.2rem;flex:1}
.t4m-card h3 a::after{content:"";position:absolute;inset:0}
.t4m-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .35rem;padding-inline:.2rem;font-family:var(--bk-font-display);font-weight:900;font-size:min(1.6rem,14cqw);line-height:1.35}
.t4m-price small{font-size:.5em;font-weight:600}
.t4m-price s{font-size:.6em;font-weight:500;opacity:.7}
.t4m-act{--bk-primary:var(--bk-surface);--bk-on-primary:var(--bk-ink);position:absolute;z-index:1;bottom:.5rem;inset-inline-end:.5rem;filter:drop-shadow(0 .15rem .4rem rgb(0 0 0/.32))}
.t4m-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:1rem;border-radius:9rem;background:var(--bk-surface);color:var(--bk-ink);font-weight:700}
.t4m-act-out{border-radius:9rem;background:var(--bk-surface);color:var(--bk-ink);padding:.45rem .9rem;font-weight:700;font-size:.9375rem}
.t4m-gone .t4m-shot img{opacity:.45}
@media (prefers-reduced-motion:reduce){.t4m-shot img{transition:none}}
`;

/** A card with no other beside it lies across: its photo, and its words next
 *  to it. `row` is what holds the one card. */
export const sellaAcross = (row: string) => `
${row} .t4m-card{display:grid;grid-template:minmax(0,1fr) auto/minmax(0,1fr) minmax(0,1fr);column-gap:clamp(1rem,3vw,2.5rem);align-items:end}
${row} .t4m-shot{grid-row:1/3}
${row} .t4m-card h3{margin:0;font-size:clamp(1.25rem,3.4vw,2.25rem);font-weight:700}
${row} .t4m-price{font-size:min(9cqw,3.25rem)}
`;
