// The pink plaster wall every part of this look stands against.

/** Where the look's own photos live. */
export const PHOTOS = "/example-products/looks/t6_sandana";

/** The wall in the sun, the letters painted on it, and the ink on it. */
export const SUNLIT = "#fd5a8c";
export const PAINT = "#fff4ea";
export const WINE = "#43081f";

/** Real plaster in any colour: a grey photo of it, dyed by the colour. */
export const plaster = (colour: string) =>
  ({ backgroundColor: colour, backgroundImage: `url(${PHOTOS}/plaster.webp)`, backgroundSize: "380px", backgroundBlendMode: "multiply" }) as const;

const WIDE = /[سشصضWMmw]/;
const NARROW = /[\s!؟?.,،'’اأإآلييىئدذرزوؤءiljtfrI1-]/;

/** About how many letter heights wide a word is, so the page can size it
 *  before the font has loaded. Errs on the wide side. */
export const widthOf = (word: string) => Math.max(1.6, [...word].reduce((sum, c) => sum + (WIDE.test(c) ? 1.12 : NARROW.test(c) ? 0.46 : 0.64), 0.15));
