import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { AdminRole } from "@/types/admin";

/*
 * Merchants saved views in the database (admin_saved_views): every staff
 * member reads the team's shared views and their own, each naming its maker;
 * saves once per request id; deletes their own, and a super admin any
 * shared one. Each save and delete is in the staff log.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const ALI = "22222222-2222-4222-8222-222222222222";
const VIEW = "33333333-3333-4333-8333-333333333333";
const REQ = "44444444-4444-4444-8444-444444444444";
const NONE = { planFilter: null, statusFilter: null, cityFilter: null, balanceFilter: null, healthFilter: null };

type Result = { data: unknown; error: { message: string; code?: string } | null };
type Call = { table: string; method: string; args: unknown[] };

/** Each table answers the next result queued for it; every builder method chains. */
const answers: Record<string, Result[]> = {};
const calls: Call[] = [];

function builder(table: string) {
  const answer = () => Promise.resolve(answers[table]?.shift() ?? { data: null, error: null });
  const q: Record<string, unknown> = {};
  for (const method of ["select", "or", "order", "limit", "eq", "in", "insert", "delete"]) {
    q[method] = (...args: unknown[]) => {
      calls.push({ table, method, args });
      return q;
    };
  }
  q.maybeSingle = answer;
  q.single = answer;
  q.then = (resolve: (r: Result) => void) => answer().then(resolve);
  return q;
}

vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => ({ from: builder }) }));

const logAdminAction = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminAction }));

let role: AdminRole = "support_staff";
vi.mock("@/lib/api-auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-auth")>()),
  requireAdminFromRequest: vi.fn(async () => ({ user: { id: ME, email: "me@example.com" }, role })),
}));

const { GET, POST } = await import("./route");
const { DELETE } = await import("./[id]/route");

const row = (over: Record<string, unknown> = {}) => ({
  id: VIEW,
  created_by: ME,
  name: "My big shops",
  filters: { ...NONE, planFilter: "enterprise" },
  shared: false,
  created_at: "2026-12-14T08:00:00Z",
  ...over,
});

function post(body: unknown) {
  return POST(new NextRequest("http://localhost/api/merchants/saved-views", { method: "POST", body: JSON.stringify(body) }));
}
function del(id = VIEW) {
  return DELETE(new NextRequest(`http://localhost/api/merchants/saved-views/${id}`, { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  for (const key of Object.keys(answers)) delete answers[key];
  calls.length = 0;
  role = "support_staff";
  logAdminAction.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("GET /api/merchants/saved-views", () => {
  it("reads shared views and mine, naming each maker and what I may delete", async () => {
    answers.admin_saved_views = [
      { data: [row({ id: "a", created_by: ALI, name: "Trials", shared: true }), row()], error: null },
    ];
    answers.user_profiles = [
      { data: [{ id: ALI, display_name: "Ali", email: "ali@example.com", avatar_url: null }], error: null },
    ];
    const res = await GET(new NextRequest("http://localhost/api/merchants/saved-views"));
    expect(res.status).toBe(200);
    const { views } = await res.json();
    expect(views).toEqual([
      expect.objectContaining({ id: "a", creator_name: "Ali", mine: false, can_delete: false, shared: true }),
      expect.objectContaining({ id: VIEW, creator_name: null, mine: true, can_delete: true }),
    ]);
    expect(calls).toContainEqual({ table: "admin_saved_views", method: "or", args: [`shared.eq.true,created_by.eq.${ME}`] });
  });

  it("lets a super admin delete a colleague's shared view", async () => {
    role = "super_admin";
    answers.admin_saved_views = [{ data: [row({ created_by: ALI, shared: true })], error: null }];
    const { views } = await (await GET(new NextRequest("http://localhost/api/merchants/saved-views"))).json();
    expect(views[0]).toMatchObject({ mine: false, can_delete: true });
  });

  it("answers 500 when the read fails, never an empty list", async () => {
    answers.admin_saved_views = [{ data: null, error: { message: "timeout" } }];
    const res = await GET(new NextRequest("http://localhost/api/merchants/saved-views"));
    expect(res.status).toBe(500);
  });
});

describe("POST /api/merchants/saved-views", () => {
  const body = { name: "  Basra low wallets ", filters: { ...NONE, cityFilter: "basra" }, shared: true, request_id: REQ };

  it("saves the view under the caller and logs it", async () => {
    answers.admin_saved_views = [{ data: row({ name: "Basra low wallets", shared: true }), error: null }];
    const res = await post(body);
    expect(res.status).toBe(201);
    const insert = calls.find((c) => c.method === "insert");
    expect(insert?.args[0]).toEqual({
      created_by: ME,
      name: "Basra low wallets",
      filters: { ...NONE, cityFilter: "basra" },
      shared: true,
      request_id: REQ,
    });
    expect(logAdminAction).toHaveBeenCalledWith(expect.anything(), "save_merchant_view", {
      details: { view_id: VIEW, name: "Basra low wallets", shared: true },
    });
  });

  it("answers a repeat of one save with the first view and logs nothing again", async () => {
    answers.admin_saved_views = [
      { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "admin_saved_views_request_id_key"' } },
      { data: row(), error: null },
    ];
    const res = await post(body);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ view: { id: VIEW }, duplicate: true });
    expect(calls).toContainEqual({ table: "admin_saved_views", method: "eq", args: ["created_by", ME] });
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("refuses a view with no name, a name too long, or bad filters", async () => {
    for (const bad of [
      { ...body, name: "   " },
      { ...body, name: "x".repeat(61) },
      { ...body, filters: { planFilter: 3 } },
      { ...body, shared: "yes" },
    ]) {
      const res = await post(bad);
      expect(res.status).toBe(400);
    }
    expect(calls.some((c) => c.method === "insert")).toBe(false);
  });

  it("tells a tab from before request ids to reload", async () => {
    const res = await post({ ...body, request_id: undefined });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/reload/i);
  });
});

describe("DELETE /api/merchants/saved-views/[id]", () => {
  it("deletes my own view and logs it", async () => {
    answers.admin_saved_views = [{ data: row(), error: null }, { data: { id: VIEW }, error: null }];
    const res = await del();
    expect(res.status).toBe(200);
    expect(calls.some((c) => c.method === "delete")).toBe(true);
    expect(logAdminAction).toHaveBeenCalledWith(expect.anything(), "delete_merchant_view", {
      details: { view_id: VIEW, name: "My big shops", shared: false, made_by: ME },
    });
  });

  it("refuses support staff a colleague's shared view", async () => {
    answers.admin_saved_views = [{ data: row({ created_by: ALI, shared: true }), error: null }];
    const res = await del();
    expect(res.status).toBe(403);
    expect((await res.json()).permission).toBe("delete_any_saved_view");
    expect(calls.some((c) => c.method === "delete")).toBe(false);
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("lets a super admin delete a colleague's shared view", async () => {
    role = "super_admin";
    answers.admin_saved_views = [{ data: row({ created_by: ALI, shared: true }), error: null }, { data: { id: VIEW }, error: null }];
    const res = await del();
    expect(res.status).toBe(200);
  });

  it("answers 404 for a view that is gone, someone's private view, or no uuid", async () => {
    answers.admin_saved_views = [{ data: null, error: null }];
    expect((await del()).status).toBe(404);

    role = "super_admin";
    answers.admin_saved_views = [{ data: row({ created_by: ALI, shared: false }), error: null }];
    expect((await del()).status).toBe(404);

    expect((await del("not-a-uuid")).status).toBe(404);
    expect(calls.some((c) => c.method === "delete")).toBe(false);
  });
});
