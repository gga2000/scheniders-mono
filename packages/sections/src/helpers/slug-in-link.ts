/** The slug (or id) in a link to a category or a product of the store; null
 *  for any other link. */
export function slugInLink(href: string | undefined, to: "categories" | "products"): string | null {
  const [, place, slug] = /^\/([^/]+)\/([^/?#]+)/.exec(href?.trim() ?? "") ?? [];
  if (place !== to || !slug) return null;
  try {
    return decodeURIComponent(slug);
  } catch {
    // Typed by hand with a broken "%": no slug of ours looks like that.
    return slug;
  }
}
