// What the product page asks for because of the look the store wears. Lists,
// because the page must not load the templates: size-looks.test.ts reads them
// back from the templates.

/** The looks whose own pages draw products to scale from the size typed on them (a section with `drawsSize`): the page asks for the size in the open. */
export const LOOKS_THAT_DRAW_SIZES: ReadonlySet<string> = new Set(["showroom", "t2_enamel", "t4_dar"]);

/** The looks with details of their own (t2/details.ts): the page offers the ones the shop's list lacks. */
export const LOOKS_WITH_DETAILS: ReadonlySet<string> = new Set(["t2_volt", "t2_nightdesk", "t2_enamel", "t2_livery", "t2_workshop"]);
