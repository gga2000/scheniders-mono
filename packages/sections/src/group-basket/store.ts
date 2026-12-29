"use client";

// =====================================================================
// The shared basket this phone is in («اطلبوا سوا»)
// =====================================================================
// While a phone is in one, its cart is its part of it (rules and words:
// @scheniders/shared/group-basket). Kept here is what only the phone knows:
// which part the store has of it, and the cart it put aside to come in. When
// the basket is done, what was ordered leaves the cart and the old cart comes
// back. sync.ts tells the store each time the cart changes.
// =====================================================================

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { cartLineKey, type CartItem } from "@scheniders/shared";
import type { GroupLine, GroupState, GroupSummary } from "@scheniders/shared/group-basket";
import { loadSavedCart, useCart, useCartHydrated } from "../helpers/cart-store";
import { onOtherTabs, phoneStorage } from "../helpers/phone-storage";

const NAME = "scheniders-group";

/** The basket this phone is in. */
export interface GroupRecord {
  tenantId: string;
  /** What the store said about it last. */
  group: GroupSummary;
  /** This phone's part as the store has it, and when it was last sent. */
  sent: GroupLine[];
  at: number;
  /** What was in the cart before this phone came in. */
  aside: CartItem[];
}

/** The basket of the phone's cookie, as the server drew it into this page. */
export interface ServedGroup {
  group: GroupSummary;
  state: GroupState;
}

interface Kept {
  record: GroupRecord | null;
  /** Baskets this phone is done with: a page drawn before that still speaks of them. */
  done: string[];
}
/** A basket that closed under the shopper. */
export interface GroupClosed {
  group: GroupSummary;
  why: Exclude<GroupState, "open">;
}

interface GroupStore extends Kept {
  /** The basket the store itself has spoken of since this page opened. */
  heard: string | null;
  /** One that closed, until the shopper has read it. */
  over: GroupClosed | null;
}

export const useGroupStore = create<GroupStore>()(
  persist((): GroupStore => ({ record: null, done: [], heard: null, over: null }), {
    name: NAME,
    storage: phoneStorage<Kept>(),
    partialize: ({ record, done }) => ({ record, done }),
    // As the cart: empty on the server and in the first drawing, read in by <CartHydrator>.
    skipHydration: true,
  }),
);

/** Reads the saved record in: another tab may have changed it. */
export const loadSavedGroup = (): void => void useGroupStore.persist.rehydrate();

/** Shows what another tab does to the basket. Returns the stop. */
export const followGroupTabs = (): (() => void) => onOtherTabs(NAME, loadSavedGroup);

const useGroupLoaded = () =>
  useSyncExternalStore(
    (onChange) => useGroupStore.persist.onFinishHydration(onChange),
    () => useGroupStore.persist.hasHydrated(),
    () => false,
  );

/** What the cart is as a part: products and quantities, never a price. */
export const partOf = (items: readonly CartItem[]): GroupLine[] =>
  items.map((item) => ({
    product_id: item.product_id,
    variant_id: item.variant_id,
    quantity: item.quantity,
    ...(item.box_pieces ? { box_pieces: item.box_pieces.map((piece) => piece.product_id) } : {}),
    ...(item.gift_wrap ? { gift_wrap: true as const } : {}),
  }));

const lineId = (line: GroupLine) => `${line.product_id}:${line.variant_id ?? ""}:${cartLineKey(line) ?? ""}`;
const piecesOf = (lines: readonly { quantity: number }[]) => lines.reduce((sum, line) => sum + line.quantity, 0);

/** The cart as saved on this phone now. */
export function savedCart(): CartItem[] {
  loadSavedCart();
  return useCart.getState().items;
}

/** This phone is in the basket from now on. */
export function comeIn(record: GroupRecord): void {
  loadSavedGroup();
  const { code } = record.group;
  useGroupStore.setState((s) => ({ record, done: s.done.filter((gone) => gone !== code), heard: code, over: null }));
}

/**
 * This phone is done with the basket: its pieces that were `ordered` leave the
 * cart, everything else stays, and the cart from before comes back.
 */
export function goOut(code: string, ordered: boolean): void {
  loadSavedGroup();
  const { record } = useGroupStore.getState();
  const inIt = record?.group.code === code;
  // Before the cart changes: what happens to it now is no part of the basket.
  useGroupStore.setState((s) => ({ record: inIt ? null : record, done: [code, ...s.done.filter((gone) => gone !== code)].slice(0, 5) }));
  if (!inIt) return;
  const items = savedCart();
  const { updateQuantity, bringBack } = useCart.getState();
  if (ordered) {
    const went = new Map(record.sent.map((line) => [lineId(line), line.quantity]));
    for (const item of items) {
      const quantity = went.get(lineId(partOf([item])[0]));
      if (quantity) updateQuantity(item.product_id, item.variant_id, item.quantity - quantity, item.line_key);
    }
  }
  bringBack(record.aside);
}

/** The basket this phone is in, or null. Before the phone's own record is read, what the server drew. */
export function useGroup(served: ServedGroup | null = null): GroupSummary | null {
  const loaded = useGroupLoaded();
  const { record, done } = useGroupStore();
  const drawn = served?.state === "open" ? served.group : null;
  if (!loaded) return drawn;
  if (!record) return drawn && !done.includes(drawn.code) ? drawn : null;
  if (served?.group.code !== record.group.code) return record.group;
  return drawn && drawn.version < record.group.version ? record.group : drawn;
}

/** How many pieces it holds, counting what this phone just put in its cart. */
export function useGroupPieces(group: GroupSummary): number {
  const sent = useGroupStore((s) => (s.record?.group.code === group.code ? s.record.sent : null));
  const inCart = useCart((s) => piecesOf(s.items));
  const cartLoaded = useCartHydrated();
  return group.pieces + (sent && cartLoaded ? inCart - piecesOf(sent) : 0);
}
