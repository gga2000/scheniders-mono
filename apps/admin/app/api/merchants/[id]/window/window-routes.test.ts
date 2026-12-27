import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/*
 * The shop window's steps (package 3) as routes: what reaches the database,
 * and how each refusal comes back. Who may call them is proven for every
 * route in app/api/route-permissions.test.ts; the rules themselves in
 * packages/supabase/tests/behaviour/shop-window.test.sql.
 */

const ADMIN = { user: { id: "11111111-1111-4111-8111-111111111111", email: "ali@example.com" }, role: "super_admin" as const };
const SHOP = "33333333-3333-4333-8333-333333333333";
const OWNER = "55555555-5555-4555-8555-555555555555";
const TX = "66666666-6666-4666-8666-666666666666";
const REQ = "44444444-4444-4444-8444-444444444444";

type Answer = { data: unknown; error: { code?: string; message: string; status?: number } | null };
const rpcAnswers: Record<string, Answer[]> = {};
const rpc = vi.fn(async (name: string) => rpcAnswers[name]?.shift() ?? { data: null, error: null });
const insert = vi.fn(async () => ({ error: null }));
const del = vi.fn(() => ({ eq: () => ({ eq: async () => ({ error: null }) }) }));
const updateUserById = vi.fn(async (): Promise<{ error: { message: string } | null }> => ({ error: null }));
const signInWithOtp = vi.fn(async (): Promise<{ error: { message: string; status?: number } | null }> => ({ error: null }));
const logAdminActivity = vi.fn(async () => undefined);

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: vi.fn(async () => ADMIN),
  requireAdminFromRequest: vi.fn(async () => ADMIN),
}));
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    rpc,
    from: () => ({ insert, delete: del }),
    auth: { signInWithOtp, admin: { updateUserById } },
  }),
}));
vi.mock("@/lib/staff-rate-limit", () => ({ staffRateLimit: vi.fn(async () => null) }));
vi.mock("@/lib/activity-logger", () => ({ logAdminActivity }));
vi.mock("@/lib/support-admin-name", () => ({ adminDisplayName: vi.fn(async () => "Ali") }));

const params = { params: Promise.resolve({ id: SHOP }) };
const post = (path: string, body: unknown, method = "POST") =>
  new NextRequest(`http://admin.test/api/merchants/${SHOP}/window/${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const facts = (owner: { user_id: string | null; email: string | null }) => ({
  data: {
    wallet: { balance_iqd: 0, fees_14d_iqd: 0, fee_days: 0, first_fee_at: null, daily_iqd: null, state: "too_early", days_left: null, by_day: [] },
    owner: { ...owner, last_seen_at: null, active_days: [], other_shops: [] },
    receipt: null,
    chat: null,
    call_back: null,
    renewal_call: null,
  },
  error: null,
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const key of Object.keys(rpcAnswers)) delete rpcAnswers[key];
  vi.clearAllMocks();
});

describe("log a call", () => {
  it("asks for a time on 'call later' before the database", async () => {
    const { POST } = await import("./calls/route");
    const res = await POST(post("calls", { outcome: "later", note: "", call_back_at: null, request_id: REQ }), params);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Pick when to call back.");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends the call, the time and the request id in one call", async () => {
    rpcAnswers.admin_shop_window_log_call = [{ data: { call_id: TX, outcome: "later", call_back_at: "2026-12-17T07:00:00Z" }, error: null }];
    const { POST } = await import("./calls/route");
    const res = await POST(
      post("calls", { outcome: "later", note: " asks for Thursday ", call_back_at: "2026-12-17T07:00:00.000Z", request_id: REQ }),
      params,
    );
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_shop_window_log_call", {
      p_tenant_id: SHOP,
      p_admin_id: ADMIN.user.id,
      p_admin_name: "Ali",
      p_outcome: "later",
      p_note: "asks for Thursday",
      p_call_back_at: "2026-12-17T07:00:00.000Z",
      p_request_id: REQ,
    });
  });

  it("says a time out of range in staff words", async () => {
    rpcAnswers.admin_shop_window_log_call = [{ data: null, error: { code: "P0001", message: "call_back_time_out_of_range" } }];
    const { POST } = await import("./calls/route");
    const res = await POST(post("calls", { outcome: "later", note: "", call_back_at: "2027-06-01T07:00:00Z", request_id: REQ }), params);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/60 days/);
  });

  it("refuses to change a call after 10 minutes", async () => {
    rpcAnswers.admin_shop_window_edit_call = [{ data: null, error: { code: "P0001", message: "call_edit_too_late" } }];
    const { PATCH } = await import("./calls/[callId]/route");
    const res = await PATCH(post(`calls/${TX}`, { outcome: "done", note: "", call_back_at: null }, "PATCH"), {
      params: Promise.resolve({ id: SHOP, callId: TX }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/10 minutes/);
  });
});

describe("take back money", () => {
  it.each([
    ["take_back_spent", 409, /already used/],
    ["take_back_too_late", 409, /30 minutes/],
    ["take_back_done_twice", 409, /already taken back/],
    ["take_back_not_by_hand", 409, /added by hand/],
  ])("%s comes back as %i in staff words", async (code, status, words) => {
    rpcAnswers.admin_take_back_topup = [{ data: null, error: { code: "P0001", message: code } }];
    const { POST } = await import("./take-back/route");
    const res = await POST(post("take-back", { tx_id: TX, reason: "wrong shop" }), params);
    expect(res.status).toBe(status);
    expect((await res.json()).error).toMatch(words);
  });

  it("needs a reason before the database", async () => {
    const { POST } = await import("./take-back/route");
    const res = await POST(post("take-back", { tx_id: TX, reason: "x" }), params);
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("login link", () => {
  it("goes to the owner's own login email, never makes an account, and is logged", async () => {
    rpcAnswers.admin_shop_window_facts = [facts({ user_id: OWNER, email: "owner@shop.iq" })];
    const { POST } = await import("./login-link/route");
    const res = await POST(post("login-link", { email: "someone-else@evil.test" }), params);
    expect(res.status).toBe(200);
    expect(signInWithOtp).toHaveBeenCalledWith({ email: "owner@shop.iq", options: { shouldCreateUser: false } });
    expect(logAdminActivity).toHaveBeenCalledWith(expect.objectContaining({ action: "owner_login_link_sent", tenantId: SHOP }));
  });

  it("says so when the shop has no owner login", async () => {
    rpcAnswers.admin_shop_window_facts = [facts({ user_id: null, email: null })];
    const { POST } = await import("./login-link/route");
    const res = await POST(post("login-link", {}), params);
    expect(res.status).toBe(409);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });
});

describe("owner phone and email", () => {
  const body = (over: Record<string, unknown>) => ({ field: "phone", value: "07701234567", reason: "new number", dry_run: false, shared_ok: false, ...over });

  it("shows the other shops on the phone instead of saving", async () => {
    const shared = [{ id: OWNER, code: "100102", name: "Second shop" }];
    rpcAnswers.admin_change_owner_contact = [{ data: { success: false, error: "phone_on_other_shops", shared_with: shared }, error: null }];
    const { POST } = await import("./owner-contact/route");
    const res = await POST(post("owner-contact", body({})), params);
    expect(res.status).toBe(409);
    expect((await res.json()).shared_with).toEqual(shared);
  });

  it("refuses an email another login uses, before moving anything", async () => {
    rpcAnswers.admin_shop_window_facts = [facts({ user_id: OWNER, email: "old@shop.iq" })];
    rpcAnswers.admin_change_owner_contact = [{ data: { success: true, dry_run: true, from: "old@shop.iq", to: "new@shop.iq" }, error: null }];
    rpcAnswers.auth_email_in_use = [{ data: true, error: null }];
    const { POST } = await import("./owner-contact/route");
    const res = await POST(post("owner-contact", body({ field: "email", value: "New@Shop.iq" })), params);
    expect(res.status).toBe(409);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("moves the login, then the copies; a failed save moves the login back", async () => {
    rpcAnswers.admin_shop_window_facts = [facts({ user_id: OWNER, email: "old@shop.iq" })];
    rpcAnswers.admin_change_owner_contact = [
      { data: { success: true, dry_run: true, from: "old@shop.iq", to: "new@shop.iq" }, error: null },
      { data: null, error: { code: "P0001", message: "owner_contact_not_owner" } },
    ];
    rpcAnswers.auth_email_in_use = [{ data: false, error: null }];
    const { POST } = await import("./owner-contact/route");
    const res = await POST(post("owner-contact", body({ field: "email", value: "New@Shop.iq" })), params);
    expect(res.status).toBe(409);
    expect(updateUserById.mock.calls).toEqual([
      [OWNER, { email: "new@shop.iq", email_confirm: true }],
      [OWNER, { email: "old@shop.iq", email_confirm: true }],
    ]);
    // Each move is allowed once by the auth guard.
    expect(insert).toHaveBeenCalledTimes(2);
  });

  it("a check saves nothing and moves no login", async () => {
    rpcAnswers.admin_shop_window_facts = [facts({ user_id: OWNER, email: "old@shop.iq" })];
    rpcAnswers.auth_email_in_use = [{ data: false, error: null }];
    rpcAnswers.admin_change_owner_contact = [{ data: { success: true, dry_run: true, from: "old@shop.iq", to: "new@shop.iq" }, error: null }];
    const { POST } = await import("./owner-contact/route");
    const res = await POST(post("owner-contact", body({ field: "email", value: "new@shop.iq", dry_run: true })), params);
    expect(res.status).toBe(200);
    expect(updateUserById).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("admin_change_owner_contact", expect.objectContaining({ p_dry_run: true, p_owner_id: OWNER }));
  });
});
