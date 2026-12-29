// Two edges cloth has: the slow wave of a scarf that hangs, and the teeth of
// a sample cut with pinking shears.

const wave = (d: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 10' preserveAspectRatio='none'><path d='${d}'/></svg>`)}")`;

/** A wave with everything above it. */
export const HANGS = wave("M0 0H100V5C82 -1 68 -1 50 5S18 11 0 5Z");
/** The same wave, for what begins under a scarf. */
export const RISES = wave("M0 10H100V5C82 -1 68 -1 50 5S18 11 0 5Z");

/** Cuts a box's foot to one wave as wide as itself; `--wave` moves it sideways. */
export const waveMask = (deep: string) => {
  const cut = `linear-gradient(#000 0 0) 0 0/100% calc(100% - ${deep} + 1px) no-repeat,${HANGS} var(--wave,0px) 100%/100% ${deep} repeat-x`;
  return `-webkit-mask:${cut};mask:${cut}`;
};

const TEETH =
  "conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg) top/var(--tooth,8px) 51% repeat-x,conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) bottom/var(--tooth,8px) 51% repeat-x";

/** A sample in the colour behind it. */
export const SAMPLE = `.sample{-webkit-mask:${TEETH};mask:${TEETH};background-image:url(/example-products/looks/t7_shal/swatch.webp);background-size:cover;background-blend-mode:multiply}
`;
