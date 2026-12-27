// A shelf in these looks has four places in a row on a computer, or three
// where that fills its rows better, and two on a phone. A product left alone
// in its row takes the whole of it: its photo keeps its size and its shape,
// so nothing of it is cut off, and its words stand beside it, larger. So a
// shop with one product, or an odd number of them, has no holes.

/** The places of a shelf; a look adds the room between them. One that puts
 *  its first product across a phone (shasha) takes only `t8-shelf`. */
export const SHELF = "t8-shelf t8-pairs grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4";

const PHONE = "(max-width:767px)";
const TABLET = "(min-width:768px) and (max-width:1023px)";
const COMPUTER = "(min-width:1024px)";

const ALONE = [
  { media: PHONE, card: ".t8-pairs>article:last-child:nth-child(odd)", sizes: "--apart:1rem;--photo:calc(50% - var(--gap,.75rem)/2);--name:1.15rem" },
  { media: TABLET, card: ".t8-pairs>article:last-child:nth-child(3n+1)", sizes: "--apart:1.75rem;--photo:calc((100% - var(--gap,.75rem)*2)/3);--name:1.75rem;--price:2.6rem" },
  { media: COMPUTER, card: ".t8-shelf>article:only-child", sizes: "--apart:3rem;--photo:calc((100% - 3rem)/3);--name:clamp(2rem,3vw,2.75rem);--price:clamp(3rem,4.4vw,4rem)" },
];

/** What a card wears while it has a row to itself, on each kind of screen.
 *  `--photo` is how wide its photo is, as wide as in the row over it, and
 *  `--apart` the room beside it. A card with an edge of its own round the
 *  photo says how far apart two photos stand (`--gap`). */
export const aloneCss = (rules: (card: string, sizes: string) => string): string =>
  ALONE.map(({ media, card, sizes }) => `@media ${media}{${rules(`[data-store-root] ${card}`, sizes)}}`).join("\n");

/** The photo first. What a card has between its photo and its words (a
 *  radio's holes and knob) fills the room over the words. */
const BESIDE = aloneCss(
  (card, sizes) => `${card}{${sizes};grid-column:1/-1;display:grid;grid-template:minmax(0,1fr) auto/var(--photo) minmax(0,1fr);column-gap:var(--apart);align-items:end}
${card}>:first-child,${card}>:nth-child(2):last-child{grid-row:1/span 2}
${card}>:first-child{align-self:start}`,
);

const holds = (n: number) => `:has(>:nth-child(${n}):last-child)`;

export const SHELF_CSS = `
${BESIDE}
@media ${TABLET}{[data-store-root] .t8-pairs${holds(2)}{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media ${COMPUTER}{[data-store-root] .t8-shelf:is(:not(:has(>:nth-child(4))),${holds(5)},${holds(6)},${holds(9)}){grid-template-columns:repeat(3,minmax(0,1fr))}}
`;
