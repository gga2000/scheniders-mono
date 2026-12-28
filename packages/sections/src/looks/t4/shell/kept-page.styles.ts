// A shop that changes to one of these looks may keep its old product page, and
// its own colours with it. That page was drawn for dark words on a pale ground
// and for a header lying over its photo; here the page may be a strong colour,
// the words white, and the header is a bar of its own.
// - Words on the shop's second colour (the order tray, the sale disc, the
//   offer's clock) take what reads there, not the page's colour.
// - The main colour as a small sign on the page deepens until it is seen.
// - A chip on the accent, or on a tint of it, keeps words that read.
// - The shade over a photo's top was for a header's words: it goes.
// - The sunny wall ends before the product's name begins.

/** An inline colour, as the server writes it and as the browser does. */
const inline = (name: string, value: string) =>
  `:is([style^="${name}:${value}"],[style^="${name}: ${value}"],[style*=";${name}:${value}"],[style*="; ${name}: ${value}"])`;

const IN_PRIMARY = inline("color", "var(--bk-primary,");
const INK_ON_ACCENT = `${inline("background-color", "var(--bk-accent")}${inline("color", "var(--bk-ink,")}`;
const ACCENT_TINT = '[style*="var(--bk-accent, #ffd84a) 30%, var(--bk-surface"]';
const TOP_SHADE = "[data-section-type=pdp_direct_order] .pointer-events-none.top-0.h-24";

/** `root` is every page of a look on such a ground. */
export const keptPage = (root: string) => `
${root} .bk-xp-dock-seg{color:var(--bk-words-on-secondary)}
${root} .bk-xp-dock-seg+.bk-xp-dock-seg::before{background:color-mix(in srgb,var(--bk-words-on-secondary) 20%,transparent)}
${root} .bk-xp-dock-wa{color:color-mix(in srgb,var(--bk-success) 45%,var(--bk-words-on-secondary))}
${root} .bk-xp-dock-badge{background:var(--bk-words-on-secondary);color:var(--bk-secondary)}
${root} .bk-xp-dock-go{color:var(--bk-ink)}
${root} .bk-xp-dock-ok{color:var(--bk-success-text)}
${root} .schn-section .text-bk-primary{color:var(--bk-primary-text)}
${root} .schn-section :is(.material-symbols-outlined.text-bk-primary,${IN_PRIMARY}){color:var(--bk-primary-display)!important}
${root} .schn-section :is(.bg-bk-secondary.text-bk-primary,.bg-bk-secondary .text-bk-primary){color:var(--bk-primary-on-secondary)!important}
${root} .schn-section .bg-bk-primary.text-bk-secondary{color:var(--bk-secondary-on-primary)}
${root} .schn-section ${INK_ON_ACCENT}{color:var(--bk-words-on-accent)!important}
${root} .schn-section ${ACCENT_TINT}{background-color:color-mix(in srgb,var(--bk-accent) 20%,var(--bk-surface))!important}
${root} ${TOP_SHADE}{display:none}
${root} .sunlit-wall::after{height:40vw}
${root} :is([data-product-stage],[data-product-scene]) s{opacity:.76}
${root} :is([data-section-type=hero_color_block],[data-section-type=sticky_cta_bar]) s,${root} [class*="bg-bk-success/10"] .text-bk-ink-soft{color:var(--bk-ink)!important}
`;
