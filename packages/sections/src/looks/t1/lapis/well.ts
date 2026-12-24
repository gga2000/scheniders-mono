// The sunk well: the one form every photo and every field of this look sits
// in. A photo on a white table or a kitchen counter is toned by the same
// light as the rest of the tray (a multiplied pearl, then dark towards the
// edges), so ordinary merchant photos belong in it. `--k` scales the well
// for the loupe's enlarged copy of the tray.

export const WELL_CSS = `
.lz-well{position:relative;display:block;overflow:hidden;isolation:isolate;border-radius:calc(6px*var(--k,1));background:color-mix(in srgb,var(--bk-surface,#07133a) 72%,#00020f)}
.lz-well::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:#d3dbf2;mix-blend-mode:multiply}
.lz-well::after{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;border-radius:inherit;background:radial-gradient(115% 115% at 50% 44%,transparent 46%,rgb(3 8 34/.62) 100%);box-shadow:inset 0 calc(5px*var(--k,1)) calc(12px*var(--k,1)) rgb(1 4 20/.8),inset 0 0 calc(26px*var(--k,1)) rgb(3 8 34/.45),inset 0 calc(-1px*var(--k,1)) 0 rgb(170 190 255/.26)}
`;
