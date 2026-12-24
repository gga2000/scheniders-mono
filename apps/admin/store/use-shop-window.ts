import { create } from "zustand";
import type { ShopForm } from "@/lib/shop-actions";

/**
 * Call after call: one walk down the list behind the window, a call at a
 * time. The order is the list's own at the moment the round starts and never
 * changes after, so a list that reads itself again behind the window can not
 * make the round jump or show a shop twice.
 */
export interface CallRound {
  /** The shops, in the order the person saw them when the round started. */
  readonly order: readonly string[];
  /** Where in `order` the round started. */
  readonly start: number;
  /** The shops whose call was saved in this round, each once. */
  readonly called: readonly string[];
  /** The last shop is behind us: the band says the count until the window moves on. */
  readonly finished: boolean;
}

interface ShopWindowState {
  /** The shop whose window is open; null when it is closed. */
  shopId: string | null;
  /** A form to open with the window ("Top up" on a card, the call form in a round). */
  startForm: ShopForm | "call" | null;
  /** The shops of the list behind the window, in its order: what Previous and Next walk. */
  queue: readonly string[];
  /** Opened by an address and not from a list: no round starts here. */
  alone: boolean;
  round: CallRound | null;
  open: (shopId: string, startForm?: ShopForm | null) => void;
  /** Opens the one shop an address names, with no list to walk. */
  openAlone: (shopId: string) => void;
  close: () => void;
  setQueue: (ids: readonly string[]) => void;
  /** Starts a round at the open shop. Nothing happens when one runs, or when no shop comes after this one. */
  startRound: () => void;
  /** The call on `shopId` was saved. */
  countCall: (shopId: string) => void;
  /** Leaves `shopId` for the round's next shop, or finishes the round after its last. Nothing when the window shows another shop or no round runs. */
  nextInRound: (shopId: string) => void;
  /** Stops the round; the shop stays open. */
  endRound: () => void;
}

/**
 * The shop window over Merchants: which shop it shows and the list it pages
 * through. The list views say their order (setQueue) and open a shop; the
 * window itself is drawn once, by ShopWindowHost.
 */
export const useShopWindow = create<ShopWindowState>((set) => ({
  shopId: null,
  startForm: null,
  queue: [],
  alone: false,
  round: null,
  open: (shopId, startForm = null) =>
    set(({ round }) => {
      // A running round goes on while the window stays on its shops; any other shop ends it.
      const running = round && !round.finished && round.order.includes(shopId) ? round : null;
      return { shopId, startForm: startForm ?? (running ? "call" : null), alone: false, round: running };
    }),
  openAlone: (shopId) => set({ shopId, startForm: null, alone: true, round: null }),
  close: () => set({ shopId: null, startForm: null, alone: false, round: null }),
  setQueue: (queue) => set({ queue }),
  startRound: () =>
    set(({ shopId, queue, alone, round }) => {
      if (shopId === null || alone || round) return {};
      const place = queuePlace(queue, shopId);
      return place?.next ? { round: { order: queue, start: place.at, called: [], finished: false } } : {};
    }),
  countCall: (shopId) =>
    set(({ round }) => (round && round.order.includes(shopId) && !round.called.includes(shopId) ? { round: { ...round, called: [...round.called, shopId] } } : {})),
  nextInRound: (from) =>
    set(({ shopId, round }) => {
      if (shopId !== from || !round || round.finished) return {};
      const next = queuePlace(round.order, from)?.next;
      return next ? { shopId: next, startForm: "call" } : { round: { ...round, finished: true } };
    }),
  endRound: () => set({ round: null }),
}));

/** Where `shopId` stands in the queue, and its neighbours; null when the list does not hold it. */
export function queuePlace(queue: readonly string[], shopId: string) {
  const at = queue.indexOf(shopId);
  if (at < 0) return null;
  return { at, of: queue.length, previous: queue[at - 1] ?? null, next: queue[at + 1] ?? null };
}

/** The round's line on `shopId`: how many were called, how many come after this shop, and how far along the walk is (0 to 1). */
export function roundCount(round: CallRound, shopId: string): { called: number; left: number; share: number } {
  const at = Math.max(round.start, round.order.indexOf(shopId));
  const called = round.called.length;
  if (round.finished) return { called, left: 0, share: 1 };
  const left = round.order.length - 1 - at;
  const passed = at - round.start;
  return { called, left, share: passed + left > 0 ? passed / (passed + left) : 0 };
}
