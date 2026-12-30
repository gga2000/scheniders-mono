// =====================================================================
// The sizes to choose from: boxes painted on the pitch
// =====================================================================
// The boxes the player with the number stands behind, on the product page and
// in the sheet that asks for a size: painted edge to edge, figures as on a
// shirt, the chosen one in white cloth. `--row` is how wide the row is, so that
// the figures fill their boxes; `--line` is the paint, `--box` the ground in
// it. The two are set where the look's own colours are (`KIT` in skin.tsx).
// =====================================================================

import { FINE, TILE } from "./pitch";

/** So many boxes in a row that no row but the last is short, and that one by
 *  one box at most. */
const COLUMNS = [1, 2, 3, 4, 5, 6, 4, 4, 5, 5, 6, 6];

/** The painted boxes of one group of choices; `group` is its selector. */
export const ladder = (group: string) => {
  const box = `${group} .t1-opt`;
  return `
${group}{--columns:1;gap:var(--line);padding-block:var(--line);overflow:clip;grid-template-columns:repeat(var(--columns),minmax(0,1fr))!important}
${COLUMNS.map((columns, i) => `${group}:not([data-wide]):has(>:nth-child(${i + 1}):last-child){--columns:${columns}}`).join("")}
${group}:not([data-wide]):has(>:nth-child(13)){grid-template-columns:repeat(auto-fit,minmax(3.5rem,1fr))!important}
${group}[data-wide]{grid-template-columns:repeat(auto-fit,minmax(7rem,1fr))!important}
${group}[data-want]{outline-offset:-3px}
${box}{min-height:4rem;padding:.25rem;border-radius:0;box-shadow:0 0 0 var(--line) var(--bk-chalk);background:${TILE} 30% 60%/${FINE} var(--box);background-blend-mode:hard-light;font-family:var(--bk-font-display);font-size:1.375rem;font-weight:900;line-height:1.1;white-space:nowrap;-webkit-tap-highlight-color:transparent}
${group}[data-wide] .t1-opt{padding-inline:.6rem;font-size:1.125rem;line-height:1.3;white-space:normal}
${group}[data-figures]:not([data-wide]) .t1-opt{font-family:var(--bk-font-figures);font-size:min(1.75rem,calc((var(--row)/var(--columns) - .9rem)/(var(--chars,2)*.5)));font-weight:700}
${box}[aria-pressed=true]{background:var(--bk-cloth);color:var(--bk-words-on-cloth)}
${group}[data-figures]:not([data-wide]) .t1-opt[aria-pressed=true]{color:var(--bk-on-cloth)}
${box}:disabled{background:linear-gradient(to top right,transparent calc(50% - .1rem),color-mix(in srgb,var(--bk-chalk) 70%,transparent) calc(50% - .1rem) calc(50% + .1rem),transparent calc(50% + .1rem)),${TILE} 30% 60%/${FINE} var(--box);background-blend-mode:normal,hard-light;color:color-mix(in srgb,var(--bk-ink) 55%,transparent);text-decoration:none}
${box}:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
@media (hover:hover){${box}:not(:disabled,[aria-pressed=true]):hover{background:color-mix(in srgb,var(--bk-chalk) 26%,var(--box))}}
`;
};
