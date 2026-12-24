import type { TopupQueueItem } from "@/lib/topup-queue";

/**
 * Which receipt is open on Payments, apart from the list it came from. Money
 * goes to the receipt on screen, so only a press or a finished decision may
 * change it: a new read of the queue updates the open receipt, and when a
 * colleague decided it meanwhile it stays, as it was last read, until staff
 * leave it.
 */
export interface ReceiptDesk {
  openId: string | null;
  /** Receipts opened so far, as last read. They stay drawn, so typing on one is there on coming back. */
  seen: TopupQueueItem[];
  /** The open one opened by itself a moment ago. */
  resting: boolean;
}

export const EMPTY_DESK: ReceiptDesk = { openId: null, seen: [], resting: false };

/** The desk after a read of the queue: the same object when nothing on it changed. */
export function syncDesk(desk: ReceiptDesk, rows: TopupQueueItem[]): ReceiptDesk {
  const waiting = new Map(rows.map((row) => [row.id, row]));
  const openId = desk.openId ?? rows[0]?.id ?? null;
  const seen = desk.seen.flatMap((row) => waiting.get(row.id) ?? (row.id === openId ? row : []));
  if (openId !== null && !seen.some((row) => row.id === openId)) {
    const row = waiting.get(openId);
    if (row) seen.push(row);
  }
  const same = openId === desk.openId && seen.length === desk.seen.length && seen.every((row, at) => row === desk.seen[at]);
  return same ? desk : { ...desk, openId, seen };
}

/** Staff pressed a receipt in the list. */
export function openOnDesk(desk: ReceiptDesk, row: TopupQueueItem): ReceiptDesk {
  if (desk.openId === row.id) return desk;
  const seen = desk.seen.some((kept) => kept.id === row.id) ? desk.seen : [...desk.seen, row];
  return { openId: row.id, seen, resting: false };
}

/**
 * A decision on `id` went through; `before` is the list it was decided in.
 * The one after it opens, or the oldest when it was the last. If staff opened
 * another receipt while the answer was on its way, theirs stays open.
 */
export function decideOnDesk(desk: ReceiptDesk, before: TopupQueueItem[], id: string): ReceiptDesk {
  const seen = desk.seen.filter((row) => row.id !== id);
  if (desk.openId !== id) return { ...desk, seen };
  const left = before.filter((row) => row.id !== id);
  const next = before[before.findIndex((row) => row.id === id) + 1] ?? left[0];
  if (!next) return EMPTY_DESK;
  return { ...openOnDesk({ ...desk, seen }, next), resting: true };
}
