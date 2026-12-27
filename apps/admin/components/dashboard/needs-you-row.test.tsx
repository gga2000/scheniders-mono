import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupportTask } from "@/lib/support";

/*
 * The Dashboard's four numbers (d7): each is a link to where the work is, a
 * number that could not be read says so instead of 0, and only four true
 * zeros say that nothing waits.
 */

const reads = vi.hoisted(() => ({ role: "super_admin" as string | null, receipts: {}, work: {}, calls: {}, money: {}, status: {} }));
vi.mock("@/hooks/use-admin-auth", () => ({ useAdminAuth: () => ({ role: reads.role }) }));
vi.mock("@/hooks/use-receipts-queue", () => ({ useReceiptsQueue: () => reads.receipts }));
vi.mock("@/components/layout/bell/use-bell-work", () => ({ useBellWork: () => reads.work }));
vi.mock("@/hooks/use-support-cases", () => ({ useSupportTasks: () => reads.calls }));
vi.mock("@/hooks/use-needs-money", () => ({ useNeedsMoney: () => reads.money }));
vi.mock("@/hooks/use-system-status", () => ({ useSystemStatus: () => reads.status }));

const { NeedsYouRow } = await import("./needs-you-row");
const { needState } = await import("./needs-you");

const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const landed = <T,>(data: T) => ({ data, isError: false, isRefetchError: false, isFetching: false, errorUpdateCount: 0, dataUpdatedAt: now, refetch: () => {} });
const failed = { ...landed(undefined), isError: true, errorUpdateCount: 1 };
const task = (due_at: string, owner_id: string | null) => ({ due_at, owner_id }) as SupportTask;
const board = (states: string[], checked_at: string | null = ago(2)) => ({
  board: { checked_at, parts: states.map((state, i) => ({ part: ["orders", "store"][i], state })), incidents: [], off: [], month_up_pct: 100 },
});

const text = () => renderToStaticMarkup(createElement(NeedsYouRow)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(() => {
  reads.role = "super_admin";
  reads.receipts = landed([{ created_at: ago(30) }, { created_at: ago(125) }]);
  reads.work = landed({ receipts: { count: 2, mine: 0, again: 0, items: [] } });
  reads.calls = landed({ me: "noor", tasks: [task(ago(60), "noor"), task(ago(5), "karrar"), task(ago(5), null), task(ago(-60), "noor")] });
  reads.money = landed({ shops: [{ reasons: ["locked", "debt"] }, { reasons: ["debt"] }] });
  reads.status = landed(board(["down", "ok"]));
});

describe("NeedsYouRow", () => {
  it("counts receipts, the team's late calls, locked shops and parts down, each a link to its place", () => {
    expect(text()).toMatch(/2 Receipts to check Oldest 2 h ago 3 Late calls The whole team&#x27;s 1 Shops locked Not paid 1 System parts down/);
    const html = renderToStaticMarkup(createElement(NeedsYouRow));
    for (const href of ["/payments", "/support?view=today", "/payments?tab=needs-money", "/status"]) expect(html).toContain(`href="${href}"`);
  });

  it("counts the receipts added by themselves with the ones that wait", () => {
    reads.work = landed({ receipts: { count: 5, mine: 0, again: 3, items: [] } });
    expect(text()).toContain("5 Receipts to check Oldest 2 h ago");
    reads.receipts = landed([]);
    expect(text()).toContain("3 Receipts to check Added by themselves, look again");
  });

  it("counts only their own late calls for support staff", () => {
    reads.role = "support_staff";
    expect(text()).toContain("1 Late calls Yours");
  });

  it("says a number could not load on its own cell, never 0", () => {
    reads.money = failed;
    expect(text()).toContain("? Shops locked Could not load this number. Try again");
    expect(text()).toContain("2 Receipts to check");
  });

  it("says so when the system checks stopped, instead of 0 parts down", () => {
    reads.status = landed(board(["ok", "ok"], ago(40)));
    expect(text()).toContain("? System parts down The checks stopped");
  });

  it("says nothing waits only on four true zeros", () => {
    reads.receipts = landed([]);
    reads.calls = landed({ me: "noor", tasks: [] });
    reads.money = landed({ shops: [] });
    reads.status = landed(board(["ok", "warn"]));
    expect(text()).toContain("Nothing waits on you");
    reads.money = failed;
    expect(text()).not.toContain("Nothing waits on you");
  });
});

describe("needState", () => {
  it("keeps a number whose refresh failed, with when it is from", () => {
    expect(needState({ ...landed([1, 2]), isError: true, isRefetchError: true }, (rows) => rows.length)).toEqual({ kind: "count", count: 2, keptFrom: now });
  });

  it("stays failed while it is asked again, and waits before the first answer", () => {
    expect(needState({ ...landed(undefined), isFetching: true, errorUpdateCount: 1 }, () => 0)).toEqual({ kind: "failed", retrying: true });
    expect(needState({ ...landed(undefined), isFetching: true }, () => 0)).toEqual({ kind: "loading" });
  });
});
