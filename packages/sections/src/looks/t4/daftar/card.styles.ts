/** One thing from the shop: its photo as a tall tile, then its name, and a
 *  large price with the add button on its line. The same card everywhere. */
export const DAFTAR_CARD_CSS = `
.t4n-card{position:relative;display:flex;flex-direction:column;height:100%}
.t4n-shot{position:relative;aspect-ratio:4/5;border-radius:.4rem;overflow:hidden;background:var(--bk-surface-alt)}
.t4n-shot img{transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.t4n-card:hover .t4n-shot img{transform:scale(1.045)}
.t4n-card h3{margin-top:.75rem;font-weight:500;font-size:1rem;line-height:1.5}
.t4n-card h3 a::after{content:"";position:absolute;inset:0}
.t4n-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.15rem .35rem;margin-top:auto;min-height:3.1rem}
.t4n-price{font-family:var(--bk-font-display);font-weight:900;font-size:1.5rem;line-height:1.4;white-space:nowrap}
.t4n-price small{font-size:.5em;font-weight:600}
.t4n-price s{font-size:.6em;font-weight:500;opacity:.7;margin-inline-start:.35rem}
.t4n-act{position:relative;z-index:1}
.t4n-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:.9rem;border-radius:var(--bk-radius-button,.75rem);background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700}
.t4n-act-out{font-weight:700;font-size:.9375rem;color:var(--bk-ink-soft)}
.t4n-gone .t4n-shot img{opacity:.45}
@media (prefers-reduced-motion:reduce){.t4n-shot img{transition:none}}
`;
