"use client";

// What a shopper does with a shared basket. Each one asks the store first:
// the phone changes only once the store has said yes.

import { useCart } from "../helpers/cart-store";
import { askGroup, type GroupAnswer } from "./calls";
import { comeIn, goOut, loadSavedGroup, partOf, savedCart, useGroupStore } from "./store";

/** This phone's cart becomes a basket that others can add to. */
export async function startGroup(tenantId: string, name: string): Promise<GroupAnswer> {
  const items = partOf(savedCart());
  const at = Date.now();
  const answer = await askGroup(tenantId, { action: "start", name, items, at });
  if (answer.kind === "in") comeIn({ tenantId, group: answer.group, sent: items, at, aside: [] });
  return answer;
}

/** This phone comes into somebody's basket with nothing in it yet: what its cart held waits till the basket is done. */
export async function joinGroup(tenantId: string, code: string, name: string): Promise<GroupAnswer> {
  const answer = await askGroup(tenantId, { action: "join", code, name });
  if (answer.kind !== "in") return answer;
  loadSavedGroup();
  const { record } = useGroupStore.getState();
  // It came in before, in another tab: its cart is its part already.
  if (record?.group.code === code) return answer;
  // The store took it out of its other basket.
  if (record) goOut(record.group.code, false);
  comeIn({ tenantId, group: answer.group, sent: [], at: 0, aside: savedCart() });
  useCart.getState().clearCart();
  return answer;
}

/** «أطلب وحدي»: this phone goes, and what it added goes with it. */
export async function leaveGroup(tenantId: string, code: string): Promise<GroupAnswer> {
  const answer = await askGroup(tenantId, { action: "leave", code });
  if (answer.kind === "left") goOut(code, false);
  return answer;
}
