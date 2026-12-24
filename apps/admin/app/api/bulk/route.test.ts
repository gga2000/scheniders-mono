import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import type { AdminRole } from "@/types/admin";

/*
 * Bulk top-up used to call a non-existent `increment_wallet_balance` RPC, fall
 * back to a non-existent `wallets` table, insert type 'top_up' (the CHECK only
 * allows 'topup'), swallow every error and still answer { success: true }.
 * It must credit through admin_topup_wallet and report any failure.
 */

const state: { role: AdminRole } = { role: "super_admin" };
const ADMIN_ID = "aaaaaaaa-1111-4222-8333-444444444444";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const REQUEST = "cccccccc-1111-4222-8333-444444444444";

vi.mock("@/lib/api-auth", async () => {
  const { hasPermission } = await import("@/lib/admin-permissions");
  return {
    requireAdminPermission: async (_req: NextRequest, action: Parameters<typeof hasPermission>[1]) => {
      if (!hasPermission(state.role, action)) {
        return NextResponse.json({ error: `Forbidden: missing permission "${action}"` }, { status: 403 });
      }
      return { user: { id: ADMIN_ID, email: "ops@example.com" }, role: state.role };
    },
  };
});

const rpc = vi.fn();
const from = vi.fn();
// The per-staff limit has its own test (lib/staff-rate-limit.test.ts).
vi.mock("@/lib/staff-rate-limit", () => ({ staffRateLimit: async () => null }));
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => ({ rpc, from }) }));

const logAdminActivityBatch = vi.fn(async () => {});
vi.mock("@/lib/activity-logger", () => ({ logAdminActivityBatch }));

const { POST } = await import("./route");

const req = (body: unknown) =>
  new NextRequest("http://admin.test/api/bulk", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const topUp = (amount_iqd: unknown, tenant_ids = [T1, T2], request_id: unknown = REQUEST) =>
  req({ action: "top_up", tenant_ids, params: { amount_iqd, description: "Promo credit", request_id } });

const extendTrial = (
  days: unknown,
  tenant_ids: unknown[] = [T1, T2],
  reason: unknown = "Ramadan promo",
  request_id: unknown = REQUEST,
) => req({ action: "extend_trial", tenant_ids, params: { days, reason, request_id } });

const extended = (tenantId: string) => ({
  data: { success: true, tenant_id: tenantId, trial_ends_at: "2026-12-01T00:00:00+00:00", subscriptions_moved: 1 },
  error: null,
});

// The shops' names, read only to name the shops a bulk action did not do.
const NAMES: Record<string, string> = { [T1]: "Kut Shop", [T2]: "Najaf Gifts" };
const namesTable = (table: string) => ({
  select: () => ({
    in: async (_column: string, ids: string[]) => ({
      data: table === "tenants" ? ids.filter((id) => NAMES[id]).map((id) => ({ id, business_name: NAMES[id] })) : [],
      error: null,
    }),
  }),
});

beforeEach(() => {
  state.role = "super_admin";
  rpc.mockReset();
  from.mockReset();
  from.mockImplementation(namesTable);
  logAdminActivityBatch.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/bulk top_up", () => {
  it("credits every wallet through admin_topup_wallet and never touches tables directly", async () => {
    rpc.mockResolvedValue({ data: { success: true, new_balance: 15000 }, error: null });
    const res = await POST(topUp(10_000));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, affected: 2 });
    expect(rpc).toHaveBeenCalledTimes(2);
    for (const tid of [T1, T2]) {
      expect(rpc).toHaveBeenCalledWith("admin_topup_wallet", {
        _tenant_id: tid,
        _amount: 10_000,
        _description: "Promo credit",
        _created_by: ADMIN_ID,
        _payment_method: "manual",
        // One reference per request and shop: a retry of the same request
        // finds it in the ledger and credits nothing.
        _reference_id: `admin_topup:${REQUEST}:${tid}`,
      });
    }
    expect(rpc).not.toHaveBeenCalledWith("increment_wallet_balance", expect.anything());
    expect(from).not.toHaveBeenCalledWith("wallets");
    expect(from).not.toHaveBeenCalledWith("wallet_transactions");
  });

  it("keeps the database's own words out of what staff see, and names the shop", async () => {
    rpc
      .mockResolvedValueOnce({ data: { success: true, new_balance: 15000 }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'deadlock detected on relation "wallet"' } });
    const body = await (await POST(topUp(10_000))).json();

    expect(body.failed).toEqual([
      {
        tenant_id: T2,
        name: "Najaf Gifts",
        error: "The top-up could not be confirmed. Check the wallet before trying again: a retry from this browser within the hour adds it once at most.",
      },
    ]);
    expect(JSON.stringify(body)).not.toMatch(/deadlock/);
  });

  it("still reports what was credited when the names cannot be read", async () => {
    from.mockImplementation(() => ({
      select: () => ({ in: async () => ({ data: null, error: { message: "timeout" } }) }),
    }));
    rpc
      .mockResolvedValueOnce({ data: { success: true, new_balance: 15000 }, error: null })
      .mockResolvedValueOnce({ data: { success: false, error: "No wallet found" }, error: null });
    const body = await (await POST(topUp(10_000))).json();

    expect(body.succeeded).toEqual([{ tenant_id: T1, new_balance: 15000, duplicate: false }]);
    expect(body.failed).toEqual([
      { tenant_id: T2, name: null, error: "This shop has no wallet yet, so nothing was added." },
    ]);
  });

  it("reports failure instead of success when a wallet could not be credited", async () => {
    rpc
      .mockResolvedValueOnce({ data: { success: true, new_balance: 15000 }, error: null })
      .mockResolvedValueOnce({ data: { success: false, error: "No wallet found" }, error: null });
    const res = await POST(topUp(10_000));
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
    expect(body.failed).toEqual([
      { tenant_id: T2, name: "Najaf Gifts", error: "This shop has no wallet yet, so nothing was added." },
    ]);
    expect(body.succeeded).toEqual([{ tenant_id: T1, new_balance: 15000, duplicate: false }]);
    // Only the credited tenant is audited as topped up.
    expect(logAdminActivityBatch).toHaveBeenCalledTimes(1);
    expect(logAdminActivityBatch).toHaveBeenCalledWith(
      expect.objectContaining({ tenantIds: [T1], action: "bulk_top_up", adminUserId: ADMIN_ID }),
    );
  });

  it("reports an RPC transport error as failure", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    const res = await POST(topUp(10_000, [T1]));
    expect(res.status).toBe(500);
    expect((await res.json()).success).toBe(false);
  });

  it.each([999, 1500.5, 10_000_001, "10000"])("rejects amount_iqd %s", async (amount) => {
    const res = await POST(topUp(amount));
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  // null, not undefined: an undefined argument would fall back to the helper's default id.
  it.each([undefined, null, "", "  ", "ok", 42, "x".repeat(501)])(
    "refuses a bulk top-up with no usable reason (%s) before any wallet",
    async (description) => {
      const res = await POST(
        req({ action: "top_up", tenant_ids: [T1, T2], params: { amount_iqd: 5000, description, request_id: REQUEST } }),
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/reason/i);
      expect(rpc).not.toHaveBeenCalled();
      expect(logAdminActivityBatch).not.toHaveBeenCalled();
    },
  );

  it.each([null, "", "not-a-uuid"])("refuses a top-up without a valid request id (%s), asking the page to reload", async (requestId) => {
    const res = await POST(topUp(10_000, [T1, T2], requestId));
    expect(res.status).toBe(400);
    // Round 19 (structure new 5): the top-up said "params.request_id is
    // required and must be a UUID" where every other money form says reload.
    expect((await res.json()).error).toBe("This page is out of date. Reload it and try again");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a retry after a partial failure audits only the wallet credited now", async () => {
    // T1 was credited by the first attempt of this request; T2 goes through now.
    rpc
      .mockResolvedValueOnce({ data: { success: true, new_balance: 15000, duplicate: true }, error: null })
      .mockResolvedValueOnce({ data: { success: true, new_balance: 10000 }, error: null });
    const res = await POST(topUp(10_000));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.succeeded).toEqual([
      { tenant_id: T1, new_balance: 15000, duplicate: true },
      { tenant_id: T2, new_balance: 10000, duplicate: false },
    ]);
    expect(logAdminActivityBatch).toHaveBeenCalledWith(
      expect.objectContaining({ tenantIds: [T2], action: "bulk_top_up" }),
    );
  });

  it("refuses support_staff", async () => {
    state.role = "support_staff";
    const res = await POST(topUp(10_000));
    expect(res.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a tenant id that is not a UUID", async () => {
    const res = await POST(req({ action: "top_up", tenant_ids: ["1 or 1=1"], params: { amount_iqd: 10_000, request_id: REQUEST } }));
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});

/*
 * Bulk extend-trial used to write tenants.trial_ends_at itself: it skipped the
 * bill date, extended shops that were not on trial, swallowed every failure
 * and still answered { affected: <all> }. It must go through
 * admin_extend_trial per shop and report what really happened.
 */
describe("POST /api/bulk extend_trial", () => {
  it("extends every shop through admin_extend_trial with the acting admin, never a table write", async () => {
    rpc.mockResolvedValueOnce(extended(T1)).mockResolvedValueOnce(extended(T2));
    const res = await POST(extendTrial(14));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, affected: 2 });
    for (const tid of [T1, T2]) {
      // One request id for the whole ask, sent with each shop (#1196).
      expect(rpc).toHaveBeenCalledWith("admin_extend_trial_once", {
        _request_id: REQUEST,
        _tenant_id: tid,
        _days: 14,
        _reason: "Ramadan promo",
        _admin_user_id: ADMIN_ID,
        _actor_email: "ops@example.com",
        _source: "bulk",
      });
    }
    expect(from).not.toHaveBeenCalled();
    // The RPC writes each shop's audit row; the route adds no second one.
    expect(logAdminActivityBatch).not.toHaveBeenCalled();
  });

  it("reports the shops that were refused instead of counting them as extended", async () => {
    rpc
      .mockResolvedValueOnce(extended(T1))
      .mockResolvedValueOnce({ data: { success: false, error: "not_trial" }, error: null });
    const res = await POST(extendTrial(7));
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.success).toBe(false);
    expect(body.succeeded).toEqual([{ tenant_id: T1, trial_ends_at: "2026-12-01T00:00:00+00:00" }]);
    expect(body.failed).toEqual([{ tenant_id: T2, name: "Najaf Gifts", error: "This shop is no longer on trial. Reload the page to see it" }]);
  });

  it("reports a database error for one shop as a failure and still tries the rest", async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { message: "deadlock detected" } })
      .mockResolvedValueOnce(extended(T2));
    const res = await POST(extendTrial(7));
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.failed).toEqual([{ tenant_id: T1, name: "Kut Shop", error: "Failed to extend trial" }]);
    expect(body.succeeded).toEqual([{ tenant_id: T2, trial_ends_at: "2026-12-01T00:00:00+00:00" }]);
  });

  it.each([0, 91, 7.5, "7", undefined])("rejects days %s", async (days) => {
    const res = await POST(extendTrial(days));
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([null, "", "  ", "ok", 42, "x".repeat(501)])("rejects reason %s", async (reason) => {
    const res = await POST(extendTrial(7, [T1, T2], reason));
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a bulk extension with no reason", async () => {
    const res = await POST(req({ action: "extend_trial", tenant_ids: [T1, T2], params: { days: 7, request_id: REQUEST } }));
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends the reason trimmed", async () => {
    rpc.mockResolvedValueOnce(extended(T1));
    const res = await POST(extendTrial(7, [T1], "  courier strike  "));
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_extend_trial_once", expect.objectContaining({ _reason: "courier strike" }));
  });

  it.each([
    ["missing", req({ action: "extend_trial", tenant_ids: [T1, T2], params: { days: 7, reason: "Ramadan promo" } })],
    ["empty", extendTrial(7, [T1, T2], "Ramadan promo", "")],
    ["not an id", extendTrial(7, [T1, T2], "Ramadan promo", "not-a-uuid")],
  ])("asks a page whose request id is %s to reload, before the database", async (_case, request) => {
    const res = await POST(request);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Reload/);
    expect(rpc).not.toHaveBeenCalled();
  });
});

/*
 * Bulk suspend, reactivate and change plan wrote the picked shops straight to
 * the tables: "active" over a shop on trial (never locked, never asked to pay)
 * and over a paused shop, the demo store suspended, a plan on the shop that
 * its subscription did not get, then one log insert that could fail alone.
 * Each shop goes through admin_update_shop, which checks, writes and logs
 * together, and the answer says which shops were refused and why.
 */
describe("POST /api/bulk suspend, reactivate, change_plan", () => {
  const shop = (tenantId: string, over: Record<string, unknown> = {}) => ({
    data: { success: true, tenant_id: tenantId, status: "active", plan: "starter", auto_renew: true, pending_plan: null, changed: [], ...over },
    error: null,
  });

  it.each([
    ["suspend", undefined, { _status: "suspended", _plan: null }],
    ["reactivate", undefined, { _status: "active", _plan: null }],
    ["change_plan", { plan: "internal", reason: " Our own test shops " }, { _status: null, _plan: "internal", _reason: "Our own test shops" }],
    ["change_plan", { plan: "professional", reason: "Owners asked" }, { _status: null, _plan: "professional", _reason: "Owners asked" }],
  ])("%s asks the database once per shop, with the acting admin, never a table write", async (action, params, asked) => {
    rpc.mockResolvedValueOnce(shop(T1)).mockResolvedValueOnce(shop(T2));
    const res = await POST(req({ action, tenant_ids: [T1, T2], params }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, affected: 2 });
    expect(rpc).toHaveBeenCalledTimes(2);
    for (const tid of [T1, T2]) {
      expect(rpc).toHaveBeenCalledWith("admin_update_shop", {
        _tenant_id: tid,
        ...asked,
        _auto_renew: null,
        _admin_user_id: ADMIN_ID,
        _actor_email: "ops@example.com",
        _source: "bulk",
      });
    }
    expect(from).not.toHaveBeenCalled();
    // The database call writes each shop's log row; the route adds no second one.
    expect(logAdminActivityBatch).not.toHaveBeenCalled();
  });

  it("reactivate reports what each shop came back as, and the shops that were refused", async () => {
    rpc
      .mockResolvedValueOnce(shop(T1, { status: "trial", changed: ["status_change"] }))
      .mockResolvedValueOnce({ data: { success: false, error: "paused" }, error: null });
    const res = await POST(req({ action: "reactivate", tenant_ids: [T1, T2] }));
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.success).toBe(false);
    expect(body.error).toBe("Not changed for 1 of 2 merchant(s); 1 were changed");
    expect(body.succeeded).toEqual([{ tenant_id: T1, status: "trial", plan: "starter" }]);
    expect(body.failed).toEqual([{ tenant_id: T2, name: "Najaf Gifts", error: "This shop is paused. Lift the pause first (on its page)." }]);
  });

  it("suspend does not count the demo store as suspended", async () => {
    rpc.mockResolvedValueOnce({ data: { success: false, error: "demo_store" }, error: null });
    const res = await POST(req({ action: "suspend", tenant_ids: [T1] }));

    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      success: false,
      succeeded: [],
      failed: [{ tenant_id: T1, name: "Kut Shop", error: "This is the demo store. Its status does not change." }],
    });
  });

  it("reports a database error for one shop as a failure and still tries the rest", async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { message: "deadlock detected" } })
      .mockResolvedValueOnce(shop(T2, { status: "suspended", changed: ["status_change"] }));
    const res = await POST(req({ action: "suspend", tenant_ids: [T1, T2] }));
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.failed).toEqual([{ tenant_id: T1, name: "Kut Shop", error: "Failed to change this shop" }]);
    expect(body.succeeded).toEqual([{ tenant_id: T2, status: "suspended", plan: "starter" }]);
  });

  it.each([
    undefined,
    {},
    { plan: "gold", reason: "Moving them" },
    { plan: 7, reason: "Moving them" },
    { plan: "enterprise", reason: "Moving them" },
    // Round 19: a plan decides what each shop pays, so bulk asks why, as one shop does.
    { plan: "starter" },
    { plan: "starter", reason: "..." },
    { plan: "starter", reason: " ok " },
  ])("change_plan refuses params %j before the database", async (params) => {
    const res = await POST(req({ action: "change_plan", tenant_ids: [T1], params }));

    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("support staff cannot run a bulk action", async () => {
    state.role = "support_staff";
    const res = await POST(req({ action: "suspend", tenant_ids: [T1] }));

    expect(res.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });
});

/*
 * Bulk "Send Notification" told staff it had sent a message to every picked
 * shop. It sent nothing: the route only wrote a log line. The action is gone,
 * so the route must refuse it and leave no "sent" line in the staff log.
 */
describe("POST /api/bulk send_notification", () => {
  it("is refused and writes nothing to the staff log", async () => {
    const res = await POST(
      req({ action: "send_notification", tenant_ids: [T1, T2], params: { message: "Your trial ends soon" } }),
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "Invalid input" });
    expect(logAdminActivityBatch).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });
});

/*
 * "Select all" can tick more shops than one action takes. The answer was
 * "Invalid input"; now it says the limit and the count, and does nothing.
 */
describe("POST /api/bulk with more than 100 shops", () => {
  it("is refused with the limit and the count, before any shop is touched", async () => {
    const ids = Array.from({ length: 150 }, () => crypto.randomUUID());
    const res = await POST(req({ action: "suspend", tenant_ids: ids }));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Pick at most 100 shops (150 ticked)." });
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
    expect(logAdminActivityBatch).not.toHaveBeenCalled();
  });
});
