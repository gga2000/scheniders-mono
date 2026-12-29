import { T4_ROOT } from "./base.styles";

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

const TRAY = `${T4_ROOT} .bk-xp-dock`;
const IN_PRIMARY = inline("color", "var(--bk-primary,");
const INK_ON_ACCENT = `${inline("background-color", "var(--bk-accent")}${inline("color", "var(--bk-ink,")}`;
const ACCENT_TINT = '[style*="var(--bk-accent, #ffd84a) 30%, var(--bk-surface"]';
const TOP_SHADE = "[data-section-type=pdp_direct_order] .pointer-events-none.top-0.h-24";

export const KEPT_PAGE_CSS = `
${TRAY}-seg{color:var(--bk-words-on-secondary)}
${TRAY}-seg+.bk-xp-dock-seg::before{background:color-mix(in srgb,var(--bk-words-on-secondary) 20%,transparent)}
${TRAY}-wa{color:color-mix(in srgb,var(--bk-success) 45%,var(--bk-words-on-secondary))}
${TRAY}-badge{background:var(--bk-words-on-secondary);color:var(--bk-secondary)}
${TRAY}-go{color:var(--bk-ink)}
${TRAY}-ok{color:var(--bk-success-text)}
${T4_ROOT} .schn-section .text-bk-primary{color:var(--bk-primary-text)}
${T4_ROOT} .schn-section :is(.material-symbols-outlined.text-bk-primary,${IN_PRIMARY}){color:var(--bk-primary-display)!important}
${T4_ROOT} .schn-section :is(.bg-bk-secondary.text-bk-primary,.bg-bk-secondary .text-bk-primary){color:var(--bk-primary-on-secondary)!important}
${T4_ROOT} .schn-section .bg-bk-primary.text-bk-secondary{color:var(--bk-secondary-on-primary)}
${T4_ROOT} .schn-section ${INK_ON_ACCENT}{color:var(--bk-words-on-accent)!important}
${T4_ROOT} .schn-section ${ACCENT_TINT}{background-color:color-mix(in srgb,var(--bk-accent) 20%,var(--bk-surface))!important}
${T4_ROOT} ${TOP_SHADE}{display:none}
${T4_ROOT} .sunlit-wall::after{height:40vw}
${T4_ROOT} :is([data-product-stage],[data-product-scene]) s{opacity:.76}
${T4_ROOT} :is([data-section-type=hero_color_block],[data-section-type=sticky_cta_bar]) s,${T4_ROOT} [class*="bg-bk-success/10"] .text-bk-ink-soft{color:var(--bk-ink)!important}
`;
