import { supportWaitMinutes } from "@scheniders/shared/support-hours";
import type { MyWork, MyWorkCall, MyWorkChat, MyWorkDone, MyWorkReceipt, MyWorkShop } from "@/lib/my-work";
import { dayProgress } from "@/lib/my-work";
import type { StaffTask } from "@/lib/staff-tasks";
import { isLateWait } from "@/lib/wait-tone";

/*
 * My work as one to-do list (round 2, Ali 16 Dec 2026): what stands on it, in
 * which order, and the day's counts. The page draws it, components/my-work.
 */

export type TodoEntry =
  /** `call`: the same shop is on the call list too, so one call can cover both. */
  | { key: string; kind: "task"; task: StaffTask; call: MyWorkCall | null }
  /** `task`: a task about the same shop. */
  | { key: string; kind: "call"; call: MyWorkCall; task: StaffTask | null }
  | { key: string; kind: "chat"; chat: MyWorkChat }
  | { key: string; kind: "receipt"; receipt: MyWorkReceipt }
  | { key: string; kind: "shop"; shop: MyWorkShop };

/**
 * The order of the list: tasks from Ali, then late calls, chats waiting,
 * receipts, calls on time today, and shops in trouble last (they wait days,
 * not minutes).
 */
export function todoEntries(work: MyWork): TodoEntry[] {
  const callOf = (task: StaffTask) => work.calls.items.find((call) => call.tenant_id === task.tenant_id) ?? null;
  const callEntry = (call: MyWorkCall) => ({
    key: `call:${call.id}`,
    kind: "call" as const,
    call,
    task: work.tasks.open.find((task) => task.tenant_id === call.tenant_id) ?? null,
  });
  return [
    ...work.tasks.open.map((task) => ({ key: `task:${task.id}`, kind: "task" as const, task, call: callOf(task) })),
    ...work.calls.items.filter((call) => call.late).map(callEntry),
    ...work.chats.items.map((chat) => ({ key: `chat:${chat.id}`, kind: "chat" as const, chat })),
    ...work.receipts.items.map((receipt) => ({ key: `receipt:${receipt.id}`, kind: "receipt" as const, receipt })),
    ...work.calls.items.filter((call) => !call.late).map(callEntry),
    ...work.shops.items.map((shop) => ({ key: `shop:${shop.tenant_id}`, kind: "shop" as const, shop })),
  ];
}

/**
 * The shops of the list that are worked in the shop window, in the list's
 * order, each once: what the window pages through. Chats, receipts and
 * welcome calls have pages of their own.
 */
export function todoShopIds(work: MyWork): string[] {
  const ids = todoEntries(work).flatMap((entry) => {
    if (entry.kind === "call") return entry.call.kind === "welcome_call" ? [] : [entry.call.tenant_id];
    if (entry.kind === "shop") return [entry.shop.tenant_id];
    if (entry.kind === "task") return entry.task.tenant_id ? [entry.task.tenant_id] : [];
    return [];
  });
  return [...new Set(ids)];
}

export type TodoGroupKey = "task" | "late" | "chat" | "receipt" | "call" | "shop";

const groupOf = (entry: TodoEntry): TodoGroupKey => (entry.kind === "call" && entry.call.late ? "late" : entry.kind);

/** The list cut into its kinds, in the list's order, so each kind has its own heading. */
export function todoGroups(entries: TodoEntry[]): Array<{ key: TodoGroupKey; entries: TodoEntry[] }> {
  const groups: Array<{ key: TodoGroupKey; entries: TodoEntry[] }> = [];
  for (const entry of entries) {
    const key = groupOf(entry);
    const last = groups.at(-1);
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, entries: [entry] });
  }
  return groups;
}

/** What is red on the list: a task or a call past its time, a chat or a receipt that waited too long, a shop that cannot sell. */
export function isRed(entry: TodoEntry, nowMs: number): boolean {
  switch (entry.kind) {
    case "task":
      return entry.task.late;
    case "call":
      return entry.call.late;
    case "chat":
      return isLateWait(supportWaitMinutes(Date.parse(entry.chat.waiting_since), nowMs));
    case "receipt":
      // One added by itself: the shop has its money, nobody waits.
      return !entry.receipt.second_look && isLateWait(supportWaitMinutes(Date.parse(entry.receipt.created_at), nowMs));
    case "shop":
      return isShopStopped(entry.shop);
  }
}

/** How many are late: each one is red on the list, so the band and the rows never disagree. A stopped shop is trouble, not late. */
export function lateCount(work: MyWork, nowMs: number): number {
  const lateRows = todoEntries(work).filter((entry) => entry.kind !== "call" && entry.kind !== "shop" && isRed(entry, nowMs)).length;
  // The list shows the first calls only; their count is of all of them.
  return work.calls.late + lateRows;
}

/** Steps done and work open, tasks from Ali included. */
export function dayCounts(work: MyWork): { done: number; open: number; share: number } {
  const base = dayProgress(work);
  const done = base.done;
  const open = base.open + work.tasks.open.length;
  const total = done + open;
  return { done, open, share: total === 0 ? 1 : done / total };
}

/**
 * Chats and receipts nobody has taken: they stand on everyone's list and on no
 * one's count, so the team card names them and the two add up.
 */
export function freeToTake(work: MyWork): { chats: number; receipts: number } {
  const own = work.team.find((m) => m.id === work.person?.id);
  return {
    chats: Math.max(0, work.chats.count - (own?.chats ?? 0)),
    receipts: Math.max(0, work.receipts.count - (own?.receipts ?? 0)),
  };
}

const DONE_STEPS_SHOWN = 5;

/** The day's latest steps for the done list, without the ticks of tasks that list already shows as tasks. */
export function doneSteps(work: MyWork): MyWorkDone[] {
  const ticked = new Set<unknown>(work.tasks.done.map((task) => task.id));
  return work.done.items.filter((step) => !(step.action === "staff_task_done" && ticked.has(step.details?.task_id))).slice(0, DONE_STEPS_SHOWN);
}

/** The problems that stop a shop selling are red; the rest amber. */
const RED_PROBLEMS: ReadonlySet<string> = new Set(["billing_locked", "store_paused", "orders_stopped", "wallet_empty"]);

export const isShopStopped = (shop: Pick<MyWorkShop, "problems">): boolean => shop.problems.some((p) => RED_PROBLEMS.has(p.code));
