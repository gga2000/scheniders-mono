// =====================================================================
// The deal cover: the thank-you page opens on night blue, not on the
// receipt, when a post-purchase deal is coming for the order.
// =====================================================================
// The checkout answers `dealPending` and the order forms stash it
// (`schn:last-order`.deal_pending). The page is a full navigation, so the
// server paints the receipt before any section's JavaScript runs, and the
// deal then lands on top of it a moment later: the shopper saw the receipt
// flash. The root layout runs `dealCoverScript()` in <head>, before the
// first paint: with a pending deal for the stashed order it marks <html>
// with DEAL_COVER_ATTR, which the storefront's globals.css paints as a
// full-screen night-blue cover with a small gold spinner, under the deal
// (z-index 70). The post-purchase section lifts it (`releaseDealCover`) the
// moment it knows: the deal is on screen, or there is none. A deadline lifts
// it too, so a page whose scripts never run is never left covered.
// =====================================================================

export const DEAL_COVER_ATTR = "data-deal-cover";

/** How long the cover may stay up on its own. The upsell answer takes about
 *  a second; past this the receipt shows and the deal lands when it comes. */
export const DEAL_COVER_DEADLINE_MS = 6000;

/**
 * Put the cover up when the stash holds a pending deal for a fresh order on
 * the thank-you page. Self-contained on purpose: `dealCoverScript` serialises
 * it into the page, so it may not use anything declared outside its own body
 * (a test runs it with nothing else in scope).
 */
export function coverPendingDeal(attr: string, deadlineMs: number): void {
  if (!/\/checkout\/success\/?$/.test(window.location.pathname)) return;
  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem("schn:last-order");
  } catch {
    // Storage blocked (privacy mode): no stash, so no deal and no cover.
    return;
  }
  if (!raw) return;
  let stash: Record<string, unknown>;
  try {
    stash = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    // Not JSON: the thank-you page treats it as no stash, and so does this.
    return;
  }
  if (!stash || stash.deal_pending !== true || typeof stash.order_id !== "string") return;
  if (typeof stash.ts !== "number" || Date.now() - stash.ts > 60 * 60 * 1000) return;
  if (stash.deal_declined === stash.order_id) return;
  const root = document.documentElement;
  root.setAttribute(attr, "");
  window.setTimeout(function () {
    root.removeAttribute(attr);
  }, deadlineMs);
}

/** The inline <head> script: runs `coverPendingDeal` before the first paint. */
export function dealCoverScript(): string {
  return `(${coverPendingDeal.toString()})(${JSON.stringify(DEAL_COVER_ATTR)},${DEAL_COVER_DEADLINE_MS});`;
}

/** Lift the cover: the deal is on screen, or none is coming. */
export function releaseDealCover(): void {
  document.documentElement.removeAttribute(DEAL_COVER_ATTR);
}

/** Fired on window after a post-purchase add rewrote the `schn:last-order`
 *  stash: the confirmation section redraws its receipt from it. */
export const ORDER_UPDATED_EVENT = "schn:order-updated";
