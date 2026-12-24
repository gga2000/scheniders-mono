/**
 * A catalogue read that failed (timeout, dropped connection, 5xx, any query
 * error). That is not "no such product" or "nothing to sell": read as an empty
 * answer, a slow database turned a live product into "page not found" or
 * "sold out". Thrown instead, as TenantLookupError is for the store itself:
 * - inside `unstable_cache` nothing is stored, and a stale entry keeps being
 *   served while the background refresh fails;
 * - on a cache miss the page shows its error screen, whose button reads again.
 */
export class CatalogLookupError extends Error {
  constructor(read: string, cause: { message: string }) {
    super(`Catalogue read ${read} failed: ${cause.message}`, { cause });
    this.name = "CatalogLookupError";
  }
}

/**
 * For a part the page is whole without (related products, the products under a
 * thank-you message): a failed read leaves that part out instead of taking the
 * page down. Never for what the page is about. The read has logged its error.
 */
export async function optionalPart<T>(read: Promise<T>, without: T): Promise<T> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof CatalogLookupError) return without;
    throw error;
  }
}
