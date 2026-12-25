import { describe, expect, it } from "vitest";
import type { MyWork, MyWorkCall, MyWorkShop } from "./my-work";
import { dayCounts, doneSteps, freeToTake, isLate, isRed, isShopStopped, lateCount, todoEntries, todoGroups, todoShopIds } from "./my-work-list";
import type { StaffTask } from "./staff-tasks";

/* My work as one list: its order, what the shop window pages through, and the counts that must add up. */

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const NOOR = id(1);
const AT = "2026-12-16T08:00:00.000Z";
const NOW = Date.parse(AT);

const task = (n: number, over: Partial<StaffTask> = {}): StaffTask => ({
  id: id(n), title: `Task ${n}`, note: null, from_id: id(9), from_name: "Ali", tenant_id: null, business_name: null, display_id: null,
  due_at: null, created_at: AT, done_at: null, late: false, ...over,
});
const call = (n: number, over: Partial<MyWorkCall> = {}): MyWorkCall => ({
  id: id(n), kind: "staff_call_back", topic: null, due_at: AT, attempts: 0, late: false, phone: null, requested_by: null,
  tenant_id: id(n + 100), business_name: `Shop ${n}`, display_id: n, trial_ends_at: null, shop_status: "active", last_call: null, ...over,
});
const shop = (n: number, code: string): MyWorkShop => ({
  tenant_id: id(n + 100), business_name: `Shop ${n}`, display_id: n, problems: [{ code }], open_case: null, last_contact_at: null,
});

function work(over: Partial<MyWork> = {}): MyWork {
  return {
    now: AT, day_start: AT, person: { id: NOOR, name: "Noor", role: "support_staff" },
    calls: { count: 0, late: 0, unowned: 0, items: [] },
    chats: { count: 0, items: [] },
    shops: { count: 0, items: [] },
    receipts: { count: 0, mine: 0, again: 0, items: [] },
    done: { count: 0, items: [] },
    team: [], tasks: { open: [], done: [], team: {} }, alerts_on: [], ...over,
  };
}

const chat = { id: id(21), tenant_id: id(121), business_name: "Chat", display_id: 21, waiting_since: AT, preview: "", owner_name: null, free: true };
const receipt = { id: id(31), tenant_id: id(131), business_name: "Receipt", display_id: 31, amount_iqd: 9000, method: "qi_card", created_at: AT, mine: false, second_look: false };

const full = work({
  calls: { count: 3, late: 1, unowned: 0, items: [call(11), call(12, { late: true }), call(13, { kind: "welcome_call" })] },
  chats: { count: 1, items: [chat] },
  shops: { count: 2, items: [shop(41, "trial_ending"), shop(12, "wallet_empty")] },
  receipts: { count: 1, mine: 0, again: 0, items: [receipt] },
  tasks: { open: [task(51, { tenant_id: id(111) }), task(52)], done: [], team: {} },
});

describe("the list", () => {
  it("runs tasks, what is late, chats, receipts, calls on time, then shops, each under its own heading", () => {
    expect(todoGroups(todoEntries(full, NOW), NOW).map((group) => [group.key, group.entries.length])).toEqual([
      ["task", 2], ["late", 1], ["chat", 1], ["receipt", 1], ["call", 2], ["shop", 2],
    ]);
  });

  it("hands the shop window each shop once, in the list's order, without chats, receipts and welcome calls", () => {
    expect(todoShopIds(full)).toEqual([id(111), id(112), id(141)]);
  });

  it("calls a shop stopped only when it cannot sell", () => {
    expect(isShopStopped(shop(1, "wallet_empty"))).toBe(true);
    expect(isShopStopped(shop(1, "billing_locked"))).toBe(true);
    expect(isShopStopped(shop(1, "trial_ending"))).toBe(false);
  });
});

describe("what is late", () => {
  const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
  const chats = { count: 2, items: [{ ...chat, waiting_since: ago(14) }, { ...chat, id: id(22), waiting_since: ago(15) }] };
  const receipts = {
    count: 2,
    mine: 0,
    again: 1,
    items: [{ ...receipt, created_at: ago(40) }, { ...receipt, id: id(32), created_at: ago(300), second_look: true }],
  };

  it("counts each late row once: tasks, calls, chats from 15 minutes, receipts someone waits for", () => {
    const day = work({ ...full, chats, receipts, tasks: { open: [task(51, { late: true }), task(52)], done: [], team: {} } });
    const keys = (wanted: typeof isRed) => todoEntries(day, NOW).filter((entry) => wanted(entry, NOW)).map((entry) => entry.key);
    expect(lateCount(day, NOW)).toBe(4);
    expect(keys(isLate)).toEqual([`task:${id(51)}`, `call:${id(12)}`, `chat:${id(22)}`, `receipt:${id(31)}`]);
    // A shop that cannot sell is red too, and never "late".
    expect(keys(isRed)).toEqual([...keys(isLate), `shop:${id(112)}`]);
  });

  it("stands together right after the tasks, and a chat joins it the minute it is late", () => {
    const day = work({ ...full, chats, receipts });
    const at = (nowMs: number) =>
      todoGroups(todoEntries(day, nowMs), nowMs).map((group) => [group.key, group.entries.map((entry) => entry.key)] as const);
    expect(at(NOW).slice(1, 4)).toEqual([
      ["late", [`call:${id(12)}`, `chat:${id(22)}`, `receipt:${id(31)}`]],
      ["chat", [`chat:${id(21)}`]],
      ["receipt", [`receipt:${id(32)}`]],
    ]);
    expect(at(NOW + 60_000).slice(1, 3)).toEqual([
      ["late", [`call:${id(12)}`, `chat:${id(21)}`, `chat:${id(22)}`, `receipt:${id(31)}`]],
      ["receipt", [`receipt:${id(32)}`]],
    ]);
  });

  it("counts late calls beyond the ones the list shows", () => {
    expect(lateCount(work({ calls: { count: 12, late: 10, unowned: 0, items: [call(12, { late: true })] } }), NOW)).toBe(10);
  });
});

describe("a task and a call of the same shop", () => {
  it("know each other, and nothing else does", () => {
    const pairs = todoEntries(full, NOW).flatMap((entry) =>
      entry.kind === "task" ? [[entry.task.id, entry.call?.id ?? null]] : entry.kind === "call" ? [[entry.call.id, entry.task?.id ?? null]] : [],
    );
    expect(pairs).toEqual([[id(51), id(11)], [id(52), null], [id(12), null], [id(11), id(51)], [id(13), null]]);
  });
});

describe("the counts", () => {
  it("counts the tasks from Ali into what is open", () => {
    expect(dayCounts(full)).toEqual({ done: 0, open: 9, share: 0 });
    expect(dayCounts(work({ done: { count: 3, items: [] }, tasks: { open: [task(1)], done: [], team: {} } }))).toEqual({ done: 3, open: 1, share: 0.75 });
    expect(dayCounts(work()).share).toBe(1);
  });

  it("names what nobody took: on the list, on no one's count", () => {
    const noor = { id: NOOR, name: "Noor", role: "support_staff", calls: 3, chats: 0, shops: 2, receipts: 1, done: 0 };
    expect(freeToTake({ ...full, team: [noor] })).toEqual({ chats: 1, receipts: 0 });
  });
});

describe("what is done", () => {
  const step = (action: string, details: Record<string, unknown> | null = null) => ({ action, tenant_id: null, business_name: null, display_id: null, details, at: AT });

  it("leaves out the tick of a task the list already shows as ticked, and keeps the tick of any other", () => {
    const done = {
      done: { count: 3, items: [step("staff_task_done", { task_id: id(61) }), step("staff_task_done", { task_id: id(62) }), step("support_reply")] },
      tasks: { open: [], done: [task(61, { done_at: AT })], team: {} },
    };
    expect(doneSteps(work(done)).map((s) => s.details?.task_id ?? s.action)).toEqual([id(62), "support_reply"]);
  });

  it("shows the latest five steps", () => {
    expect(doneSteps(work({ done: { count: 8, items: Array.from({ length: 8 }, () => step("support_reply")) } }))).toHaveLength(5);
  });
});
