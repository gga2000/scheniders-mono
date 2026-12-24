export const CONTENTS_CSS = `
.t4cp{background:var(--bk-accent);color:var(--bk-on-accent);padding:3rem 1rem 3.25rem}
.t4cp-in{max-width:66rem;margin-inline:auto}
.t4cp h2{font-family:var(--bk-font-display);font-weight:800;font-size:clamp(3.6rem,19vw,11rem);line-height:1.05}
.t4cp h3{display:flex;align-items:center;min-height:2.75rem;margin-top:1.5rem;font-weight:700;font-size:1.0625rem;border-bottom:3px solid currentColor}
.t4cp h3 a{display:flex;align-items:center;min-height:2.75rem;flex:1}
.t4cp li a{display:flex;align-items:baseline;gap:.5rem;padding-block:.55rem;font-family:var(--bk-font-display);font-weight:700;font-size:1.3rem;line-height:1.5}
.t4cp li i{flex:1;min-width:1rem;border-bottom:.2rem dotted currentColor;translate:0 -.2rem;opacity:.75}
.t4cp li [data-t4-price]{white-space:nowrap;font-variant-numeric:tabular-nums}
.t4cp li small{font-size:.6em;font-weight:500}
.t4cp li s{display:none}
.t4cp li a:hover{color:var(--bk-primary)}
.t4cp-gone{text-decoration:line-through;opacity:.8}
@media (min-width:900px){.t4cp{padding:5.5rem 2.5rem 6rem}.t4cp-in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:3rem;align-items:start}.t4cp h2{position:sticky;top:11rem;font-size:6.2rem}.t4cp h3:first-child{margin-top:0}.t4cp h3{margin-top:2.75rem}.t4cp li a{font-size:1.75rem}}
`;
