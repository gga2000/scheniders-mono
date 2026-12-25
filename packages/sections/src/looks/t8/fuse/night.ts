// The page while the power is away: the shop's yellow becomes the only light
// there is, on black. `data-power=off` on a section does it for the whole
// page round it.

const GOLD = "255 203 31";

export const NIGHT_CSS = `
[data-store-root]:has([data-power=off]){--bk-surface:#070a13!important;--bk-surface-alt:#12182a!important;--bk-ink:rgb(${GOLD})!important;--bk-ink-soft:rgb(${GOLD}/.82)!important;--bk-ink-faint:rgb(${GOLD}/.64)!important;--bk-divider:rgb(${GOLD}/.22)!important;--bk-primary:rgb(${GOLD})!important;--bk-on-primary:#14100a!important;--bk-danger:#ff9a78!important}
[data-store-root]:has([data-power-back]),[data-store-root]:has([data-power-back]) :is(section,header,footer){transition:background-color 300ms ease,color 300ms ease}
@media (prefers-reduced-motion:reduce){[data-store-root]:has([data-power-back]),[data-store-root]:has([data-power-back]) :is(section,header,footer){transition:none}}
`;
