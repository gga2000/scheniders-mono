// The burgundy cloth of the outfit look. Whatever the shop writes or asks
// stands on it; the clothes never do, they stand before the wall. The weave is
// a map of light (hard-light over the shop's own second colour), so a
// merchant's palette dyes it; it shows less on a pale dye (a veil of the dye
// itself, clear where the browser cannot take a colour apart).

const WEAVE = "url(/looks/t1/outfit-cloth.webp) 0 0/3rem";
const dyed = (veil: string) => `background:linear-gradient(${veil} 0 0),${WEAVE} var(--bk-secondary)`;
export const CLOTH = `${dyed("transparent")};${dyed("oklch(from var(--bk-secondary) l c h/clamp(0,(l - .5)*1.7,.72))")};background-blend-mode:normal,hard-light`;

/** The colours of what is written on it. */
export const ON_CLOTH =
  "--on:var(--bk-words-on-secondary,#fff);color:var(--on);--bk-ink:var(--on);--bk-ink-soft:var(--on);--bk-surface:var(--bk-secondary);--bk-surface-alt:color-mix(in srgb,var(--bk-secondary) 80%,var(--on));--bk-divider:color-mix(in srgb,var(--on) 30%,transparent);--bk-danger:color-mix(in srgb,var(--t1o-danger) 40%,var(--on))";

/** The same words on the wall again, beside the outfit. */
export const ON_WALL = "color:var(--t1o-ink);--bk-ink:var(--t1o-ink);--bk-ink-soft:var(--t1o-ink);--bk-danger:var(--t1o-danger);--o-field:color-mix(in srgb,var(--t1o-ink) 12%,transparent)";

/** A patch sewn on it: where the shopper writes. The paler of the shop's wall
 *  and its words, with the other for what is typed. */
export const PATCHES = "--t1o-patch:var(--bk-surface);--t1o-on-patch:var(--bk-ink)";
export const DARK_PATCHES = "--t1o-patch:var(--bk-ink);--t1o-on-patch:var(--bk-surface)";
export const PATCH =
  "background:var(--t1o-patch);color:var(--t1o-on-patch);--bk-ink:var(--t1o-on-patch);--bk-ink-soft:var(--t1o-on-patch);--bk-surface:var(--t1o-patch);--bk-surface-alt:color-mix(in srgb,var(--t1o-patch) 84%,var(--t1o-on-patch));--o-chip:var(--bk-surface-alt);--bk-danger:var(--t1o-danger)";

/** The hem at the end of a piece of cloth: folded over, so its weave runs the
 *  other way, with its shade on whatever is sewn under it. */
export const HEM = `content:"";display:block;position:relative;z-index:9;height:1.75rem;border-bottom:1px solid rgb(255 255 255/.14);${CLOTH};box-shadow:0 .25rem .5rem rgb(0 0 0/.42);transform:scaleX(-1)`;

/** A woven label that hangs from a hem: pale satin with the sun across it. */
export const LABEL =
  "background:linear-gradient(104deg,transparent 18%,rgb(255 255 255/.34) 42%,transparent 66%),repeating-linear-gradient(rgb(0 0 0/.045) 0 1px,transparent 1px 3px),var(--t1o-patch);color:var(--t1o-on-patch);box-shadow:0 1px 0 rgb(0 0 0/.3),.375rem .625rem 1rem -.125rem rgb(0 0 0/.42)";

/** A swatch, cut with pinking shears: `teeth` to a side. */
const pinked = (teeth: number, deep: number): string => {
  const at = (n: number) => `${+n.toFixed(2)}%`;
  const side = Array.from({ length: teeth }, (_, i) => [(i + 0.5) * (100 / teeth), (i + 1) * (100 / teeth)] as const);
  const top = side.flatMap(([mid, end]) => [[mid, 0], [end, deep]] as const);
  const all = [...top, ...top.map(([x, y]) => [100 - y, x] as const), ...top.map(([x, y]) => [100 - x, 100 - y] as const), ...top.map(([x, y]) => [y, 100 - x] as const)];
  return `polygon(${all.map(([x, y]) => `${at(x)} ${at(y)}`).join()})`;
};
export const PINKED = pinked(9, 4.5);
