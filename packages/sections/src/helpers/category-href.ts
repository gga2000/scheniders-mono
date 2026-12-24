import type { Category } from "../types";

const CATEGORY_PATH = /^\/categories\/([^/?#]+)\/?$/;

/**
 * A tile's link, or every product when it opens a category the store does not
 * have (never made, deleted, hidden). The tile's photo and words are typed by
 * the merchant or the template, so nothing keeps its category alive, and the
 * shopper's first tap must not end on "page not found".
 */
export function liveCategoryHref(href: string, categories: readonly Category[]): string {
  const typed = CATEGORY_PATH.exec(href)?.[1];
  if (!typed) return href;
  return categories.some((c) => c.slug === typed || encodeURIComponent(c.slug) === typed) ? href : "/products";
}
