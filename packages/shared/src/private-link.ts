/**
 * Store pages opened from a link only one person or family was sent, whose
 * last part is the page's only secret:
 *
 *   <store>/address/<token>   where a customer writes the right address of one order
 *   <store>/b/<code>          a basket the shop's team filled (basket-link.ts)
 *   <store>/g/<code>          one basket several people fill (group-basket.ts)
 *   <store>/w/<code>          a wholesale shop's own prices, account and lists
 *
 * No tracker may see it, and nothing pops up over the one thing to do there.
 */
const PRIVATE_LINK_PATH = /^(\/s\/[^/]+)?\/(address|b|g|w)\/[^/]+\/?$/;

/** Whether a store path is one of these pages. */
export function isPrivateLinkPath(pathname: string): boolean {
  return PRIVATE_LINK_PATH.test(pathname);
}

/** The path with the link's secret left out; any other path is unchanged. */
export function scrubPrivateLinkPath(pathname: string): string {
  return isPrivateLinkPath(pathname) ? pathname.replace(/\/[^/]+\/?$/, "") : pathname;
}
