// =====================================================================
// One order bar at the bottom of the screen
// =====================================================================
// The buying sections (pdp_add_to_cart, pdp_buy_box) pin their button to
// the bottom of the screen once it scrolls away. Where the merchant also
// placed the sticky bar section (sticky_cta_bar) on the page, that is the
// page's order bar, and a second one would lie on top of it.
// =====================================================================

import type { RuntimeContext } from "@scheniders/shared";

/** True when a buying section pins its own button: the page has no order
 *  bar of its own. Known on the server from the page's sections. */
export function pinsOwnBuyBar(runtime: Pick<RuntimeContext, "page_section_types">): boolean {
  return !runtime.page_section_types?.includes("sticky_cta_bar");
}
