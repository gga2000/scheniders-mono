import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { SERVER_MAX_ROWS, supabaseStub, type Row } from "@/lib/supabase-stub.test-data";

/*
 * The bell's red row says the daily renewal job missed a shop. It used to
 * name every unpaid trial that ended more than a day ago, but under the lock
 * rule such a trial stays "trial" and is locked on purpose: the row would
 * have stayed red for good, and staff learn to ignore a bell like that.
 */

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "a", email: "a@b.co" }, role: "support_staff" }),
}));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const check = async () => (await GET(new NextRequest("http://admin.test/api/billing-check"))).json();

const NOW = Date.parse("2026-11-18T12:00:00Z");
const LONG_AGO = "2026-11-17T03:21:00Z"; // 32 hours before NOW

let n = 0;
const sub = (status: string, periodEnd: string, shop: Row, plan = "starter"): Row => {
  n += 1;
  return {
    id: `sub-${String(n).padStart(5, "0")}`,
    tenant_id: `shop-${n}`,
    status,
    plan,
    current_period_end: periodEnd,
    tenants: { business_name: `Shop ${n}`, status: "active", plan, is_demo: false, is_prospect: false, ...shop },
  };
};

beforeEach(() => {
  n = 0;
  stub = supabaseStub();
  stub.state.functions.admin_money_check = () => ({ data: { shops: 6, orders: 8, issues: [] }, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  return () => vi.useRealTimers();
});

describe("GET /api/billing-check", () => {
  it("is quiet when nothing was missed", async () => {
    stub.state.tables.subscriptions = [];
    expect(await check()).toEqual({ trialsNotBilled: [], renewalsMissed: [], moneyIssues: [] });
  });

  it("never calls a locked trial a missed job", async () => {
    // The job reached it and the wallet was short: past_due, the shop keeps "trial" and is locked.
    stub.state.tables.subscriptions = [sub("past_due", LONG_AGO, { status: "trial" })];
    expect(await check()).toEqual({ trialsNotBilled: [], renewalsMissed: [], moneyIssues: [] });
  });

  it("names a trial and a month the job never reached", async () => {
    stub.state.tables.subscriptions = [
      sub("trialing", LONG_AGO, { status: "trial" }),
      sub("active", LONG_AGO, { status: "active" }),
    ];

    expect(await check()).toEqual({
      trialsNotBilled: [{ tenant_id: "shop-1", business_name: "Shop 1", due: LONG_AGO }],
      renewalsMissed: [{ tenant_id: "shop-2", business_name: "Shop 2", due: LONG_AGO }],
      moneyIssues: [],
    });
  });

  it("gives the job 25 hours after an end before it counts as missed", async () => {
    await check();
    // NOW less 25 hours: an end at 03:00 today (9 hours ago) is not asked for;
    // one at 03:01 yesterday, which today's 03:00 run could not reach, is not either.
    expect(stub.callsTo("subscriptions.lte")).toEqual([["current_period_end", "2026-11-17T11:00:00.000Z"]]);
  });

  it("leaves out the demo store and a store built for a lead, as every list in the console does", async () => {
    stub.state.tables.subscriptions = [
      sub("active", LONG_AGO, { is_demo: true }),
      sub("trialing", LONG_AGO, { status: "trial", is_prospect: true }),
    ];
    expect(await check()).toEqual({ trialsNotBilled: [], renewalsMissed: [], moneyIssues: [] });
  });

  it("leaves out shops the job skips on purpose: on hold, paused or internal", async () => {
    stub.state.tables.subscriptions = [
      sub("active", LONG_AGO, { status: "suspended" }),
      sub("active", LONG_AGO, { status: "paused" }),
      sub("active", LONG_AGO, { status: "cancelled" }),
      sub("active", LONG_AGO, { status: "active" }, "internal"),
      // A house shop whose subscription row still names a paid plan.
      sub("active", LONG_AGO, { status: "active", plan: "internal" }),
    ];

    expect(await check()).toEqual({ trialsNotBilled: [], renewalsMissed: [], moneyIssues: [] });
  });

  it("finds a missed shop past the first 1,000 rows", async () => {
    const fine = Array.from({ length: SERVER_MAX_ROWS + 10 }, () => sub("past_due", LONG_AGO, { status: "trial" }));
    stub.state.tables.subscriptions = [...fine, sub("active", LONG_AGO, { status: "active" })];

    const body = await check();

    expect(body.renewalsMissed).toEqual([{ tenant_id: "shop-1011", business_name: "Shop 1011", due: LONG_AGO }]);
  });

  it("reads no staff log when no shop is overdue", async () => {
    stub.state.tables.subscriptions = [];
    await check();
    expect(stub.tablesRead()).toEqual(["subscriptions"]);
  });

  it("answers 500 when the staff log cannot be read, not with a quiet bell", async () => {
    stub.state.tables.subscriptions = [sub("active", LONG_AGO, { status: "active" })];
    stub.state.failing.add("admin_activity_logs");
    const res = await GET(new NextRequest("http://admin.test/api/billing-check"));
    expect(res.status).toBe(500);
  });

  it("answers 500 when the read fails, not with a quiet bell", async () => {
    stub.state.failing.add("subscriptions");
    const res = await GET(new NextRequest("http://admin.test/api/billing-check"));
    expect(res.status).toBe(500);
  });
});

/*
 * Fee audit round 1 (F-02): nothing re-checked the money. The bell's billing
 * read now carries what admin_money_check found, every shop's fees, months,
 * wallet, messages and payments recomputed against the ledger.
 */
describe("the money check in the bell's billing read", () => {
  const issue = {
    kind: "fee_missing",
    tenant_id: "shop-9",
    display_id: 100165,
    business_name: "Shop 9",
    ref: "4261102017",
    expected_iqd: 55,
    found_iqd: 0,
    at: "2026-11-29T10:00:00+00:00",
  };

  it("passes on what the check found, as the database said it", async () => {
    stub.state.tables.subscriptions = [];
    stub.state.functions.admin_money_check = () => ({ data: { shops: 6, orders: 8, issues: [issue] }, error: null });
    expect(await check()).toEqual({ trialsNotBilled: [], renewalsMissed: [], moneyIssues: [issue] });
    expect(stub.state.rpcCalls).toEqual([{ fn: "admin_money_check", args: undefined }]);
  });

  it("answers 500 when the check fails, not with a quiet bell", async () => {
    stub.state.tables.subscriptions = [];
    stub.state.functions.admin_money_check = () => ({ data: null, error: { message: "canceling statement due to statement timeout" } });
    const res = await GET(new NextRequest("http://admin.test/api/billing-check"));
    expect(res.status).toBe(500);
  });

  it("answers 500 when the check names a kind the console does not know, not with a quiet bell", async () => {
    stub.state.tables.subscriptions = [];
    stub.state.functions.admin_money_check = () => ({ data: { issues: [{ ...issue, kind: "something_new" }] }, error: null });
    const res = await GET(new NextRequest("http://admin.test/api/billing-check"));
    expect(res.status).toBe(500);
  });
});

/*
 * Round 21 (structure new 4, data new 5): the job reaches a paused or held
 * shop's month and answers on_hold, leaving it open until the first run after
 * the shop comes back. The bell called that month "not renewed" for up to a
 * day after the lift, a false alarm on the one watch that guards the renewal.
 */
describe("a month that ended while the shop was stopped", () => {
  let logId = 0;
  const log = (tenant: string, action: string, createdAt: string, details: Row): Row => {
    logId += 1;
    return { id: logId, tenant_id: tenant, action, created_at: createdAt, details };
  };
  const HOURS_AGO = (h: number) => new Date(NOW - h * 3600e3).toISOString();
  const missedIds = async () => (await check()).renewalsMissed.map((row: { tenant_id: string }) => row.tenant_id);

  beforeEach(() => {
    logId = 0;
  });

  it("waits 25 hours from the lift of a pause, by staff or by the hourly job", async () => {
    stub.state.tables.subscriptions = [
      sub("active", LONG_AGO, { status: "active" }),
      sub("active", LONG_AGO, { status: "active" }),
    ];
    stub.state.tables.admin_activity_logs = [
      log("shop-1", "pause_tenant", HOURS_AGO(24 * 6), { restrictions: { paused_until: null } }),
      log("shop-1", "unpause_tenant", HOURS_AGO(3), { status: "active", ended: true }),
      // Lifted 30 hours ago: today's 03:00 run came after it and should have renewed it.
      log("shop-2", "pause_tenant", HOURS_AGO(24 * 6), { restrictions: { paused_until: null } }),
      log("shop-2", "unpause_tenant", HOURS_AGO(30), { status: "active" }),
    ];

    expect(await missedIds()).toEqual(["shop-2"]);
  });

  it("waits 25 hours from a timed pause's end when no lift row came (the platform's lift writes none)", async () => {
    stub.state.tables.subscriptions = [
      sub("active", LONG_AGO, { status: "active" }),
      sub("active", LONG_AGO, { status: "active" }),
    ];
    stub.state.tables.admin_activity_logs = [
      log("shop-1", "pause_tenant", HOURS_AGO(24 * 6), { restrictions: { paused_until: HOURS_AGO(5) } }),
      // Lifted early by staff three days ago: the pause's later end is not when it came back.
      log("shop-2", "pause_tenant", HOURS_AGO(24 * 6), { restrictions: { paused_until: HOURS_AGO(5) } }),
      log("shop-2", "unpause_tenant", HOURS_AGO(24 * 3), { status: "active" }),
    ];

    expect(await missedIds()).toEqual(["shop-2"]);
  });

  it("waits 25 hours from a hold or a cancel undone, and not from any other status change", async () => {
    stub.state.tables.subscriptions = [
      sub("active", LONG_AGO, { status: "active" }),
      sub("active", LONG_AGO, { status: "active" }),
      sub("trialing", LONG_AGO, { status: "trial" }),
    ];
    stub.state.tables.admin_activity_logs = [
      log("shop-1", "status_change", HOURS_AGO(2), { status: "active", previous_status: "suspended", source: "single" }),
      log("shop-2", "status_change", HOURS_AGO(2), { status: "active", previous_status: "trial", source: "single" }),
      log("shop-3", "status_change", HOURS_AGO(4), { status: "trial", previous_status: "cancelled", source: "bulk" }),
    ];

    const body = await check();
    expect(body.renewalsMissed.map((row: { tenant_id: string }) => row.tenant_id)).toEqual(["shop-2"]);
    expect(body.trialsNotBilled).toEqual([]);
  });

  it("asks the staff log only for the overdue shops' pauses, lifts and status changes", async () => {
    stub.state.tables.subscriptions = [sub("active", LONG_AGO, { status: "active" })];
    await check();
    expect(stub.callsTo("admin_activity_logs.in")).toEqual([
      ["tenant_id", ["shop-1"]],
      ["action", ["pause_tenant", "unpause_tenant", "status_change"]],
    ]);
  });
});
