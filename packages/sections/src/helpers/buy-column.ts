// =====================================================================
// The narrow column a quiet list keeps to on a wide screen
// =====================================================================
// Sections that opt into `column` (the quiet accordion, the compact FAQ)
// sit in one centred column instead of the page's full width. On a product
// page that column has to be the buy column, or the list's edges stand
// out past the photo and the button above it: the plain look's buy column
// is 36rem of content (`max-w-xl` inside a 1rem-padded section), the
// express box's is `max-w-2xl` with its padding inside. Off a product page
// (the FAQ and contact pages) it is the story pages' reading column.
// =====================================================================

import type { RuntimeContext } from "@scheniders/shared";

/** Class for the list's `<Section>`. The widths count 1rem of padding each
 *  side, so the column keeps that on a computer too: the section's own gutter
 *  there is measured on the whole page, and on a wide screen it is wider than
 *  the column itself. Where the page's sections are not known, today's width
 *  (`max-w-2xl`). */
export function narrowColumnClass(runtime: Pick<RuntimeContext, "page_id" | "page_section_types">): string {
  const types = runtime.page_section_types;
  const plainBuyColumn = runtime.page_id === "product" && types !== undefined && !types.includes("pdp_express");
  // 38rem = the buy column's 36rem of content + the section's own padding.
  return plainBuyColumn ? "mx-auto max-w-[38rem] lg:px-4" : "mx-auto max-w-2xl lg:px-4";
}
