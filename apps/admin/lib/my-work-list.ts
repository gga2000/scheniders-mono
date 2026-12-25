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
 * The order of the list: tasks from Ali, then everything late (calls, chats,
 * receipts), so "start with those" is the top of the list; then chats and
 * receipts that are not late, today's calls, and shops in trouble last (they
 * wait days, not minutes).
 */
export function todoEntries(work: MyWork, nowMs: number): TodoEntry[] {
  const callOf = (task: StaffTask) => work.calls.items.find((call) => call.tenant_id === task.tenant_id) ?? null;
  const tasks = work.tasks.open.map((task): TodoEntry => ({ key: `task:${task.id}`, kind: "task", task, call: callOf(task) }));
  const calls = work.calls.items.map((call): TodoEntry => ({
    key: `call:${call.id}`,
    kind: "call",
    call,
    task: work.tasks.open.find((task) => task.tenant_id === call.tenant_id) ?? null,
  }));
  const chats = work.chats.items.map((chat): TodoEntry => ({ key: `chat:${chat.id}`, kind: "chat", chat }));
  const receipts = work.receipts.items.map((receipt): TodoEntry => ({ key: `receipt:${receipt.id}`, kind: "receipt", receipt }));
  const shops = work.shops.items.map((shop): TodoEntry => ({ key: `shop:${shop.tenant_id}`, kind: "shop", shop }));
  const late = (entry: TodoEntry) => isLate(entry, nowMs);
  const onTime = (entry: TodoEntry) => !late(entry);
  return [...tasks, ...[...calls, ...chats, ...receipts].filter(late), ...chats.filter(onTime), ...receipts.filter(onTime), ...calls.filter(onTime), ...shops];
}

/**
 * The shops of the list that are worked in the shop window, in the list's
 * order, each once: what the window pages through. Chats, receipts and
 * welcome calls have pages of their own.
 */
export function todoShopIds(work: MyWork): string[] {
  // Any moment will do: only chats and receipts move as the clock runs, and they are not in it.
  const ids = todoEntries(work, Date.parse(work.now)).flatMap((entry) => {
    if (entry.kind === "call") return entry.call.kind === "welcome_call" ? [] : [entry.call.tenant_id];
    if (entry.kind === "shop") return [entry.shop.tenant_id];
    if (entry.kind === "task") return entry.task.tenant_id ? [entry.task.tenant_id] : [];
    return [];
  });
  return [...new Set(ids)];
}

export type TodoGroupKey = "task" | "late" | "chat" | "receipt" | "call" | "shop";

/** The list cut into what is late and its kinds, in the list's order, so each has its own heading. A late task stays with the tasks. */
export function todoGroups(entries: TodoEntry[], nowMs: number): Array<{ key: TodoGroupKey; entries: TodoEntry[] }> {
  const groups: Array<{ key: TodoGroupKey; entries: TodoEntry[] }> = [];
  for (const entry of entries) {
    const key = entry.kind !== "task" && isLate(entry, nowMs) ? "late" : entry.kind;
    const last = groups.at(-1);
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, entries: [entry] });
  }
  return groups;
}

/** Past its time: a task or a call after its hour, a chat or a receipt that waited too long. A shop in trouble is never late. */
export function isLate(entry: TodoEntry, nowMs: number): boolean {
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
      return false;
  }
}

/** What is red on the list: what is late, and a shop that cannot sell. */
export const isRed = (entry: TodoEntry, nowMs: number): boolean => (entry.kind === "shop" ? isShopStopped(entry.shop) : isLate(entry, nowMs));

/** How many are late: each one wears the red label on the list, so the band and the rows never disagree. */
export function lateCount(work: MyWork, nowMs: number): number {
  // The list shows the first calls only; their count is of all of them.
  return work.calls.late + todoEntries(work, nowMs).filter((entry) => entry.kind !== "call" && isLate(entry, nowMs)).length;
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
