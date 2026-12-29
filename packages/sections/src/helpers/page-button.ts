// =====================================================================
// page-button — the order button that stands in the page itself
// =====================================================================
// The section that draws it hands it over (`ref={pageButton}`), and the bar at
// the bottom of a phone's screen may step aside while it is on screen, so that
// a shopper never sees two of the same button (sticky_cta_bar, `hide_with`).
// =====================================================================

import { create } from "zustand";

export const usePageButton = create<{ button: HTMLElement | null }>(() => ({ button: null }));

/** The ref of the page's own order button. */
export const pageButton = (button: HTMLElement | null): void => usePageButton.setState({ button });
