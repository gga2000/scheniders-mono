/** One thing from the shop. The same card stands on a page of the book, in
 *  the folded strip and in the lists; each place sets its size. */
export const DAFTAR_CARD_CSS = `
.t4n-card{container-type:inline-size;position:relative;display:flex;flex-direction:column;height:100%;min-width:0}
.t4n-shot{position:relative;aspect-ratio:3/4;border-radius:1.1rem;overflow:hidden;background:color-mix(in srgb,currentColor 14%,transparent)}
.t4n-shot img{transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.t4n-card:hover .t4n-shot img{transform:scale(1.045)}
.t4n-card h3{margin-top:.7rem;font-weight:500;font-size:1rem;line-height:1.5}
.t4n-card h3 a::after{content:"";position:absolute;inset:0}
.t4n-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .35rem;font-family:var(--bk-font-display);font-weight:900;font-size:min(1.5rem,14cqw);line-height:1.35}
.t4n-price small{font-size:.5em;font-weight:700}
.t4n-price s{font-size:.6em;font-weight:500;opacity:.75}
.t4n-act{--bk-primary:white;--bk-on-primary:color-mix(in srgb,var(--t4n-blue) 26%,black);position:absolute;z-index:1;top:.6rem;inset-inline-end:.6rem;filter:drop-shadow(0 .15rem .4rem rgb(0 0 0/.32))}
.t4n-act>a,.t4n-act-out{background:var(--bk-primary);color:var(--bk-on-primary);display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:1.1rem;border-radius:9rem;font-weight:700}
.t4n-gone .t4n-shot img{opacity:.45}
@media (prefers-reduced-motion:reduce){.t4n-shot img{transition:none}}
`;

/** A card with no other beside it lies across: its photo, and its words next
 *  to it. `row` is what holds the one card. */
export const daftarAcross = (row: string) => `
${row} .t4n-card{display:grid;grid-template:minmax(0,1fr) auto auto/minmax(0,1.1fr) minmax(0,1fr);column-gap:clamp(1.1rem,3vw,2.5rem)}
${row} .t4n-shot{grid-row:1/4}
${row} .t4n-card h3{align-self:end;margin:0;font-size:clamp(1.2rem,3.4vw,2.25rem);font-weight:700;white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3}
${row} .t4n-price{font-size:min(8cqw,3rem)}
${row} .t4n-act{position:relative;inset:auto;justify-self:start;margin-top:.5rem}
`;
