import { create } from "zustand";
import type { ShopForm } from "@/lib/shop-actions";

interface ShopWindowState {
  /** The shop whose window is open; null when it is closed. */
  shopId: string | null;
  /** A form to open with the window ("Top up" on a card). */
  startForm: ShopForm | null;
  /** The shops of the list behind the window, in its order: what Previous and Next walk. */
  queue: readonly string[];
  open: (shopId: string, startForm?: ShopForm | null) => void;
  close: () => void;
  setQueue: (ids: readonly string[]) => void;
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
  open: (shopId, startForm = null) => set({ shopId, startForm }),
  close: () => set({ shopId: null, startForm: null }),
  setQueue: (queue) => set({ queue }),
}));

/** Where `shopId` stands in the queue, and its neighbours; null when the list does not hold it. */
export function queuePlace(queue: readonly string[], shopId: string) {
  const at = queue.indexOf(shopId);
  if (at < 0) return null;
  return { at, of: queue.length, previous: queue[at - 1] ?? null, next: queue[at + 1] ?? null };
}
