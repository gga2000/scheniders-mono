// The jeweller's paper: whatever the shopper writes and the shop answers, and
// what the shop promises in writing. Dark ink on a light ground, in a shop
// that is dark everywhere else. It is made of the velvet's own colour, one
// nearly white and one deep, so it reads whatever the shop's colours are.

import { swept } from "./velvet";

/** Declared where the shop's own colours still hold, above ON_PAPER. */
export const PAPER =
  "--paper:color-mix(in srgb,var(--bk-surface) 4%,#fff);--print:var(--lit-print,color-mix(in srgb,var(--bk-surface) 38%,#000));--hole:color-mix(in srgb,var(--bk-surface) 76%,#000)";

const ink = (share: number) => `color-mix(in srgb,var(--print) ${share}%,var(--paper))`;
/** The colours of what is printed on it. */
export const ON_PAPER = `--bk-surface:var(--paper);--bk-surface-alt:${ink(7)};--bk-ink:var(--print);--bk-ink-soft:${ink(84)};--bk-ink-faint:${ink(68)};--bk-divider:${ink(16)};--bk-focus-ring:var(--print);--bk-primary-text:var(--print);--bk-primary-display:var(--print);--bk-success:#1a6a43;--bk-success-text:#1a6a43;--bk-ink-on-success:#fff;--bk-danger:#b3261e;--bk-danger-text:#b3261e;--bk-field:#fff;--bk-field-bare:#fff;--bk-scheme:light;--o-field:${ink(9)};--o-chip:#fff;--o-title:var(--print);color-scheme:light;color:var(--print)`;
/** The sheet, with the row of holes where it was torn from its book. A hole's
 *  picture is clear on all sides, or a fine line shows where it ends. */
export const SHEET = `border-radius:0 0 .25rem .25rem;background:radial-gradient(circle,var(--hole) .1875rem,transparent .21875rem) 50% -.375rem/.75rem .75rem repeat-x,var(--paper);box-shadow:${swept(".0625rem", 14, 60)}`;
/** A button that lies on it. In a black shop with a white main colour it would
 *  be white on white: it takes the colours of a button on a bar filled with
 *  ink, which is as light as the paper there. */
export const onSheet = (...parts: string[]) =>
  `[data-store-root][data-bk-scheme=dark] :is(${parts.map((part) => `[data-dressed=${part}]`).join()}){--t1-go:var(--bk-button-on-ink);--t1-on-go:var(--bk-words-on-ink-button)}`;
