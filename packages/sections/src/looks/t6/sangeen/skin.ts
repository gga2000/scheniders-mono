// The page in one tea. The opening writes how strong it is on itself
// (`data-tea`), and these rules dress everything around it.

/** A ground, its ink, and the one button that stands out on it. */
const page = (surface: string, alt: string, ink: string, rgb: string, button: string, onButton: string, danger: string) =>
  `--bk-surface:${surface}!important;--bk-surface-alt:${alt}!important;--bk-ink:${ink}!important;--bk-ink-soft:rgb(${rgb} / .82)!important;--bk-ink-faint:rgb(${rgb} / .6)!important;--bk-divider:rgb(${rgb} / .2)!important;--bk-primary:${button}!important;--bk-on-primary:${onButton}!important;--bk-danger:${danger}!important`;

/** The words on the photo itself: dark over the light tea, cream over the rest. */
export const TEA_PAGE = `
[data-tea-photo]{--tea-on-photo:#fff0d9}
[data-tea-photo=light]{--tea-on-photo:#3a1404}
[data-store-root]:has([data-tea]),[data-store-root]:has([data-tea]) :is(section,header){transition:background-color 700ms ease,color 500ms ease}
[data-store-root]:has([data-tea=light]){${page("#ffcb6e", "#ffdc9c", "#3a1404", "58 20 4", "#6d2305", "#fff0d9", "#a01508")}}
[data-store-root]:has([data-tea=medium]){${page("#ee6a10", "#f58a3c", "#260a02", "38 10 2", "#2f0f05", "#fff0d9", "#4a0000")}}
[data-store-root]:has([data-tea=strong]){${page("#450c02", "#5e1606", "#ffe6c4", "255 230 196", "#ffb45c", "#3a0b02", "#ffb09c")}}
@media (prefers-reduced-motion:reduce){[data-store-root]:has([data-tea]),[data-store-root]:has([data-tea]) :is(section,header){transition:none}}
`;
