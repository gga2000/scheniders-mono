import { titleLines, titleSize } from "../shell/title-size";

// The photo's own blue is a little darker at the top than the page, so it
// comes in softly instead of starting at a line.
export const DESK_SKYLINE_CSS = `
.t4sl{--in:clamp(3.5rem,10svh,6rem);position:relative;isolation:isolate;overflow:hidden;height:min(92svh,58rem);min-height:36rem}
.t4sl-photo{position:absolute;inset:0;z-index:-1;mask-image:linear-gradient(transparent,black var(--in));-webkit-mask-image:linear-gradient(transparent,black var(--in))}
.t4sl-photo img{object-fit:cover;object-position:50% 100%}
.t4sl-wide{display:none}
.t4sl-words{padding:var(--in) 1.25rem 0;display:grid;justify-items:start;gap:1rem}
.t4sl h2{color:var(--bk-light);font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(3.1rem,15.5vw,6rem)", "89vw")};line-height:${titleLines(1.2)};text-wrap:balance}
.t4sl a{display:inline-flex;align-items:center;gap:.6rem;min-height:3.4rem;padding-inline:1.75rem;border-radius:9rem;background:var(--bk-ink);color:var(--bk-surface);font-weight:800;font-size:1.0625rem}
@media (min-width:700px){
.t4sl{--in:clamp(2rem,5vw,5rem);height:min(56vw,100svh,72rem)}
.t4sl-tall{display:none}
.t4sl-wide{display:block}
.t4sl-words{justify-items:center;text-align:center;gap:1.25rem}
.t4sl h2{font-size:${titleSize("clamp(4rem,7.6vw,9rem)", "90vw", 2)};line-height:${titleLines(1.15)}}
}
`;
