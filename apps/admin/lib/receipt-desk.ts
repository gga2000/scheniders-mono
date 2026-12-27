import type { ReceiptRead, ReceiptReads } from "@/lib/receipt-reads";
import type { TopupQueueItem } from "@/lib/topup-queue";

/**
 * Which receipt is open on Payments, apart from the list it came from. Money
 * goes to the receipt on screen, so only a press or a finished decision may
 * change it: a new read of the queue updates the open receipt, and when a
 * colleague decided it meanwhile it stays, as it was last read, until staff
 * leave it.
 */

/** A receipt on the desk: a shop waiting for its money, or one added by itself that waits for a second look. */
export type DeskReceipt = TopupQueueItem | ReceiptRead;
export const isSecondLook = (receipt: DeskReceipt): receipt is ReceiptRead => "credited_at" in receipt;
export const isWaiting = (receipt: DeskReceipt): receipt is TopupQueueItem => !isSecondLook(receipt);

/** The ones added by themselves that nobody has looked at again. */
export const secondLooks = (reads: ReceiptReads | undefined): ReceiptRead[] => reads?.reads.filter((read) => read.credited_at !== null) ?? [];

/**
 * Everything on the desk in the order it opens: shops waiting for their money
 * first, then the second looks. One added by itself after the queue was read
 * is a second look already.
 */
export function deskReceipts(waiting: TopupQueueItem[], looks: ReceiptRead[]): DeskReceipt[] {
  const added = new Set(looks.map((look) => look.id));
  return [...waiting.filter((row) => !added.has(row.id)), ...looks];
}

export interface ReceiptDesk {
  openId: string | null;
  /** Receipts opened so far, as last read. They stay drawn, so typing on one is there on coming back. */
  seen: DeskReceipt[];
  /** The open one opened by itself a moment ago. */
  resting: boolean;
}

export const EMPTY_DESK: ReceiptDesk = { openId: null, seen: [], resting: false };

/** The desk after a read of the queue: the same object when nothing on it changed. */
export function syncDesk(desk: ReceiptDesk, rows: DeskReceipt[]): ReceiptDesk {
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
export function openOnDesk(desk: ReceiptDesk, row: DeskReceipt): ReceiptDesk {
  if (desk.openId === row.id) return desk;
  const seen = desk.seen.some((kept) => kept.id === row.id) ? desk.seen : [...desk.seen, row];
  return { openId: row.id, seen, resting: false };
}

/**
 * A decision on `id` went through; `before` is the list it was decided in.
 * The one after it opens, or the first when it was the last. If staff opened
 * another receipt while the answer was on its way, theirs stays open.
 */
export function decideOnDesk(desk: ReceiptDesk, before: DeskReceipt[], id: string): ReceiptDesk {
  const seen = desk.seen.filter((row) => row.id !== id);
  if (desk.openId !== id) return { ...desk, seen };
  const left = before.filter((row) => row.id !== id);
  const next = before[before.findIndex((row) => row.id === id) + 1] ?? left[0];
  if (!next) return EMPTY_DESK;
  return { ...openOnDesk({ ...desk, seen }, next), resting: true };
}
