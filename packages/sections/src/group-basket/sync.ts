"use client";

// =====================================================================
// Keeps the store's copy of this phone's part the same as its cart
// =====================================================================
// Each change to the cart is sent a moment after the shopper's last tap, once
// more when nobody answered, and at once when they leave the page: somebody
// who adds a piece and goes to the chat to say so must find it in the basket.
// The answer also says when the basket was ordered or its time is over.
// =====================================================================

import type { GroupLine, GroupState, GroupSummary } from "@scheniders/shared/group-basket";
import { useCart } from "../helpers/cart-store";
import { askGroup } from "./calls";
import { comeIn, goOut, loadSavedGroup, partOf, savedCart, useGroupStore, type GroupRecord, type ServedGroup } from "./store";

const PAUSE_MS = 400;
/** After an ask that nobody answered, doubled each time. */
const [AGAIN_MS, LONGEST_MS] = [5_000, 60_000];

let timer: ReturnType<typeof setTimeout> | undefined;
let sending = false;
let wait = 0;

const same = (a: GroupLine[], b: GroupLine[]) => JSON.stringify(a) === JSON.stringify(b);

const saveIn = (ms: number) => {
  clearTimeout(timer);
  timer = setTimeout(() => void saveCart(), ms);
};

/** The phone's record, when it is still of this basket. */
function recordOf(code: string): GroupRecord | null {
  loadSavedGroup();
  const { record } = useGroupStore.getState();
  return record?.group.code === code ? record : null;
}

function close(group: GroupSummary, why: Exclude<GroupState, "open">): void {
  goOut(group.code, why === "ordered");
  useGroupStore.setState({ over: { group, why } });
}

/**
 * Sends the cart when it is not what the store has. `ask` sends it either way,
 * to hear how the basket stands; `leaving` does not wait for the answer.
 */
export async function saveCart({ ask = false, leaving = false } = {}): Promise<void> {
  clearTimeout(timer);
  loadSavedGroup();
  const { record } = useGroupStore.getState();
  if (!record || (sending && !leaving)) return;
  const items = partOf(savedCart());
  if (!ask && same(items, record.sent)) return;

  // The store keeps the part with the highest number, so each has a higher one than the last.
  const at = Math.max(Date.now(), record.at + 1);
  useGroupStore.setState({ record: { ...record, at } });
  sending = true;
  const { code } = record.group;
  const answer = await askGroup(record.tenantId, { action: "part", code, items, at }, leaving);
  sending = false;

  const now = recordOf(code);
  if (!now) return;
  if (answer.kind === "none") {
    wait = Math.min(LONGEST_MS, wait * 2 || AGAIN_MS);
    return saveIn(wait);
  }
  wait = 0;
  if (answer.kind === "closed") return close(now.group, answer.why);
  if (answer.kind !== "in") return;
  // A part that was sent later was answered already.
  if (now.at === at) useGroupStore.setState({ record: { ...now, group: answer.group, sent: items }, heard: code });
  // What changed while this one was on its way.
  saveIn(PAUSE_MS);
}

/** Watches the cart while the phone is in a basket. Returns the stop. */
export function watchCart(): () => void {
  const stopCart = useCart.subscribe((cart, before) => {
    // A change in another tab is that tab's to send, and reading the saved cart in changes nothing.
    if (!document.hidden && !same(partOf(cart.items), partOf(before.items))) saveIn(PAUSE_MS);
  });
  const onSight = () => void saveCart({ leaving: document.hidden });
  const onLeave = () => void saveCart({ leaving: true });
  document.addEventListener("visibilitychange", onSight);
  window.addEventListener("pagehide", onLeave);
  return () => {
    stopCart();
    document.removeEventListener("visibilitychange", onSight);
    window.removeEventListener("pagehide", onLeave);
  };
}

/** What the server said while it drew this page, against what this phone knows. */
export function meetServed(served: ServedGroup | null, tenantId: string): void {
  loadSavedGroup();
  const { record, done, heard } = useGroupStore.getState();
  if (!served || (record && record.group.code !== served.group.code)) {
    // The page was drawn before this phone came in, or the phone lost its place.
    void saveCart({ ask: record?.group.code !== heard });
    return;
  }
  const { group, state } = served;
  if (!record && done.includes(group.code)) return;
  if (state !== "open") {
    close(group, state);
    // The cookie still names it.
    void askGroup(tenantId, { action: "leave", code: group.code });
    return;
  }
  // A phone that lost its record goes on from the cart it has.
  if (!record) comeIn({ tenantId, group, sent: partOf(savedCart()), at: 0, aside: [] });
  else useGroupStore.setState({ record: group.version > record.group.version ? { ...record, group } : record, heard: group.code });
  void saveCart();
}
