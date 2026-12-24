/**
 * The empty room a guide card keeps under the page, so the page's last row
 * scrolls clear of the card. A page that fills the window (the store editor,
 * the till) scrolls inside itself and never needs it: DashboardLayout marks
 * those with `data-fills-window`.
 */
export const GUIDE_ROOM = "in-data-fills-window:hidden";
