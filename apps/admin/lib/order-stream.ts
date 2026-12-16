/*
 * The All orders stream (build plan package 5, idea 31): the list never
 * jumps. Every 15 seconds the page reads the newest page again. Orders the
 * person already sees are updated where they stand (a new status); orders
 * that came in since wait above the list under "3 new since you looked"
 * until the person takes them in.
 */

export interface StreamItem {
  id: string;
  at: string;
}

export interface StreamView<T extends StreamItem> {
  /** What the person sees: the orders they took in, each in its newest copy. */
  list: T[];
  /** Orders newer than the top of the list, waiting under the "new" bar. */
  fresh: T[];
  /**
   * Every order of the newest page is new: more may have come in than one
   * page holds, so taking them in starts the list again from the top.
   */
  gap: boolean;
}

/** The newest order first: by time, then id, as the database pages. */
function newer(a: StreamItem, b: StreamItem): boolean {
  return a.at > b.at || (a.at === b.at && a.id > b.id);
}

export function streamView<T extends StreamItem>(shown: readonly T[], head: readonly T[]): StreamView<T> {
  const latest = new Map(head.map((order) => [order.id, order]));
  const list = shown.map((order) => latest.get(order.id) ?? order);
  const top = shown[0];
  if (!top) return { list, fresh: [], gap: false };
  const seen = new Set(shown.map((order) => order.id));
  const fresh = head.filter((order) => !seen.has(order.id) && newer(order, top));
  return { list, fresh, gap: head.length > 0 && fresh.length === head.length };
}

/** The list once the person takes the new orders in: the new ones on top, or the newest page after a gap. */
export function takeFresh<T extends StreamItem>(shown: readonly T[], head: readonly T[]): T[] {
  const { list, fresh, gap } = streamView(shown, head);
  if (gap) return [...head];
  return [...fresh, ...list];
}

/** The list with an older page under it, skipping any order already in it. */
export function appendOlder<T extends StreamItem>(shown: readonly T[], older: readonly T[]): T[] {
  const seen = new Set(shown.map((order) => order.id));
  return [...shown, ...older.filter((order) => !seen.has(order.id))];
}
