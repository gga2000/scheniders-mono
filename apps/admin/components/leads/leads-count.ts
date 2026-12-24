import { formatCount } from "@/lib/format";

/**
 * The Leads header line, on desktop and phone alike, or none. The list counts
 * drafts and Lead numbers do not, so with no filter the drafts are named apart:
 * `finished` is the Lead numbers' own count, when it is read. A list that
 * never loaded gets no line: the list says it could not load, and Lead
 * numbers count the leads from their own read, so "Could not count the leads"
 * here sat above "Leads, now 28" (round 25 UX new 3). Never "0 leads" while
 * the read is running (round 5).
 */
export function leadsCountLine(read: {
  count: number | undefined;
  neverRead: boolean;
  filtered?: boolean;
  finished?: number;
}): string | null {
  if (read.neverRead) return null;
  if (read.count === undefined) return "Counting leads...";
  const leads = (n: number) => `${formatCount(n)} ${n === 1 ? "lead" : "leads"}`;
  if (read.filtered) return `${leads(read.count)} ${read.count === 1 ? "fits" : "fit"}`;
  const drafts = read.finished === undefined ? 0 : read.count - read.finished;
  if (read.finished === undefined || drafts <= 0) return leads(read.count);
  return `${leads(read.finished)}, ${formatCount(drafts)} ${drafts === 1 ? "draft" : "drafts"}`;
}

/** A follower count in a small space: 840, 1.2K, 38K, 1.25M. The table writes it whole. */
export function shortCount(n: number): string {
  if (n < 1_000) return String(n);
  if (n < 999_500) return `${Number((n / 1_000).toFixed(n < 10_000 ? 1 : 0))}K`;
  return `${Number((n / 1_000_000).toFixed(2))}M`;
}

/** Leads on a page of the table and card views. */
export const LEADS_PAGE_SIZE = 20;

/**
 * The page to move to when the list shrank under the open one (a delete, a
 * colleague's change): its new last page. Null while the page is in the list.
 */
export function pageAfterShrink(page: number, total: number): number | null {
  const last = Math.max(1, Math.ceil(total / LEADS_PAGE_SIZE));
  return page > last ? last : null;
}
