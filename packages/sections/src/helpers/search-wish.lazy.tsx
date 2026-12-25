"use client";

// search-wish's browser code, loaded the first time a product grid's search
// finds nothing. Tests import the .client module itself (vitest alias).
import dynamic from "next/dynamic";
import type { SearchWishProps } from "./search-wish.client";

/** The download failed (a weak line): the shopper still reads the answer.
 *  Without this the section's error boundary would drop the whole grid, the
 *  search box included. */
function AnswerOnly({ emptyMessage }: SearchWishProps) {
  return <p role="status" className="py-bk-lg text-center font-bk-body text-sm text-bk-ink-soft">{emptyMessage}</p>;
}

export const SearchWish = dynamic(() => import("./search-wish.client").then((m) => m.SearchWish, () => AnswerOnly));
