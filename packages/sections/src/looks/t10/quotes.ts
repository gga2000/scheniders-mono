// A buyer's words on the page are a claim about a real person. The look shows
// a quote only while a real, approved review by that buyer still holds those
// words: a review that was edited or taken down takes its quote with it.

import { letterOf } from "../../helpers/letter-of";
import type { ReviewSummaryItem } from "../../types";
import type { RoomQuote } from "./room";

const plain = (text: string) => text.replace(/\s+/g, " ").trim();

export interface ShownQuote {
  text: string;
  author: string;
  /** The stars that buyer gave. */
  rating: number;
}

/** The quote as it may be shown, or nothing. Its pieces (cut at "...") must
 *  each stand word for word in one review by the same buyer. */
export function realQuote(quote: RoomQuote | undefined, reviews: readonly ReviewSummaryItem[] | undefined): ShownQuote | null {
  if (!quote || !reviews) return null;
  const author = plain(quote.author);
  const pieces = quote.text.split(/\.{3}|…/).map(plain).filter(Boolean);
  if (pieces.length === 0) return null;
  const review = reviews.find((r) => plain(r.author_name ?? "") === author && pieces.every((piece) => plain(r.body ?? "").includes(piece)));
  return review ? { text: plain(quote.text), author, rating: Math.round(review.rating) } : null;
}

export const realQuotes = (quotes: readonly RoomQuote[] | undefined, reviews: readonly ReviewSummaryItem[] | undefined): ShownQuote[] =>
  (quotes ?? []).flatMap((q) => realQuote(q, reviews) ?? []);

/** A review as a card shows it; one without words or a name is left out. */
export function quoteOf(review: ReviewSummaryItem): ShownQuote | null {
  const text = review.body?.trim();
  const author = review.author_name?.trim();
  return text && author ? { text, author, rating: Math.round(review.rating) } : null;
}

/** The letter on a buyer's badge: the first Arabic letter of the name where it
 *  has one («eng. سيف» is known as س), else its first letter. */
export function initialOf(name: string): string {
  const arabic = name.match(/[\u0621-\u064a\u0671-\u06d3]/);
  return arabic ? letterOf(name.slice(arabic.index)) : letterOf(name);
}
