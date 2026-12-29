/**
 * The looks whose own pages draw products to scale from the size typed on
 * them (a section with `drawsSize`): there the product page asks for the size
 * in the open. A list, because the product page must not load the templates;
 * size-looks.test.ts reads it back from them.
 */
export const LOOKS_THAT_DRAW_SIZES: ReadonlySet<string> = new Set(["showroom", "t2_enamel", "t4_dar"]);
