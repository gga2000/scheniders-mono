/**
 * The page where a customer writes the right address of one order:
 * `<store>/address/<token>`. The merchant app builds the link, the store
 * serves it. The token is the page's only secret, so no tracker may see it.
 */
const ADDRESS_LINK_PATH = /^(\/s\/[^/]+)?\/address\/[^/]+\/?$/;

/** Whether a store path is a customer's address link. */
export function isAddressLinkPath(pathname: string): boolean {
  return ADDRESS_LINK_PATH.test(pathname);
}

/** The path with the link's token left out; any other path is unchanged. */
export function scrubAddressLinkPath(pathname: string): string {
  return isAddressLinkPath(pathname) ? pathname.replace(/\/[^/]+\/?$/, "") : pathname;
}
