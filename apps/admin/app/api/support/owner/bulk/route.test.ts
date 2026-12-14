import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import type { AdminRole } from "@/types/admin";

/*
 * "Assign owner" in the merchants bulk bar writes the support desk's owner
 * (support_shop_owners) for every ticked shop at once: only to an active
 * support person, only for shops that exist, in one write, with a log row a
 * shop.
 */

const state: { role: AdminRole } = { role: "super_admin" };
const ADMIN_ID = "aaaaaaaa-1111-4222-8333-444444444444";
const NOOR = "bbbbbbbb-1111-4222-8333-444444444444";
const KARRAR = "cccccccc-1111-4222-8333-444444444444";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";

vi.mock("@/lib/api-auth", async () => {
  const { hasPermission } = await import("@/lib/admin-permissions");
  const forbidden = (action: string) => NextResponse.json({ error: "Forbidden", permission: action }, { status: 403 });
  return {
    forbidden,
    requireAdminPermission: async (_req: NextRequest, action: Parameters<typeof hasPermission>[1]) => {
      if (!hasPermission(state.role, action)) return forbidden(action);
      return { user: { id: ADMIN_ID, email: "ops@example.com" }, role: state.role };
    },
  };
});

type Result = { data?: unknown; error: { message: string } | null; count?: number | null };
type Call = { table: string; method: string; args: unknown[] };
const calls: Call[] = [];
/** Answers by table, in order. */
const answers: Record<string, Result[]> = {};

function query(table: string): unknown {
  return new Proxy(() => undefined, {
    get(_target, prop) {
      if (prop === "then") {
        return (resolve: (value: Result) => void) => resolve(answers[table]?.shift() ?? { data: null, error: null });
      }
      return (...args: unknown[]) => {
        calls.push({ table, method: String(prop), args });
        return query(table);
      };
    },
  });
}

vi.mock("@/lib/staff-rate-limit", () => ({ staffRateLimit: async () => null }));
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => ({ from: (table: string) => query(table) }) }));

const logAdminActivityBatch = vi.fn(async () => {});
vi.mock("@/lib/activity-logger", () => ({ logAdminActivityBatch }));

const { GET, POST } = await import("./route");

const post = (body: unknown) =>
  POST(
    new NextRequest("http://admin.test/api/support/owner/bulk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const get = () => GET(new NextRequest("http://admin.test/api/support/owner/bulk"));
const methods = (table: string) => calls.filter((c) => c.table === table).map((c) => c.method);

beforeEach(() => {
  state.role = "super_admin";
  calls.length = 0;
  for (const key of Object.keys(answers)) delete answers[key];
  logAdminActivityBatch.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /api/support/owner/bulk", () => {
  it("refuses support staff: it is a bulk step", async () => {
    state.role = "support_staff";
    const res = await post({ tenantIds: [T1], adminId: NOOR });
    expect(res.status).toBe(403);
    expect(calls).toEqual([]);
  });

  it.each([
    ["no shops", { tenantIds: [], adminId: NOOR }],
    ["over 100 shops", { tenantIds: Array.from({ length: 101 }, () => T1), adminId: NOOR }],
    ["a bad shop id", { tenantIds: ["nope"], adminId: NOOR }],
    ["a missing owner field", { tenantIds: [T1] }],
  ])("answers 400 for %s", async (_name, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("sets the owner for every shop in one upsert and logs a row a shop", async () => {
    answers.admin_users = [{ data: { user_id: NOOR, display_name: "Noor", email: "noor@example.com" }, error: null }];
    answers.tenants = [{ data: [{ id: T1 }, { id: T2 }], error: null }];

    const res = await post({ tenantIds: [T1, T2, T1], adminId: NOOR });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, affected: 2 });
    // The owner must be active and of a support role.
    expect(calls).toContainEqual({ table: "admin_users", method: "eq", args: ["is_active", true] });
    expect(calls).toContainEqual({ table: "admin_users", method: "in", args: ["admin_role", ["support_staff", "super_admin"]] });
    const upsert = calls.find((c) => c.table === "support_shop_owners" && c.method === "upsert");
    const rows = upsert?.args[0] as { tenant_id: string; admin_id: string; assigned_by: string }[];
    expect(rows.map((r) => r.tenant_id)).toEqual([T1, T2]);
    expect(rows.every((r) => r.admin_id === NOOR && r.assigned_by === ADMIN_ID)).toBe(true);
    expect(upsert?.args[1]).toEqual({ onConflict: "tenant_id" });
    expect(logAdminActivityBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        adminUserId: ADMIN_ID,
        tenantIds: [T1, T2],
        action: "support_shop_assigned",
        details: { admin_id: NOOR, admin_name: "Noor" },
      }),
    );
  });

  it("refuses a null owner: an unowned shop gets an owner again within minutes", async () => {
    const res = await post({ tenantIds: [T1], adminId: null });

    expect(res.status).toBe(400);
    expect(methods("support_shop_owners")).toEqual([]);
  });

  it("refuses an owner who is not active support staff or a super admin, and writes nothing", async () => {
    answers.admin_users = [{ data: null, error: null }];

    const res = await post({ tenantIds: [T1], adminId: NOOR });

    expect(res.status).toBe(409);
    expect(methods("support_shop_owners")).toEqual([]);
    expect(logAdminActivityBatch).not.toHaveBeenCalled();
  });

  it("changes nothing when a picked shop is gone", async () => {
    answers.admin_users = [{ data: { user_id: NOOR, display_name: "Noor", email: null }, error: null }];
    answers.tenants = [{ data: [{ id: T1 }], error: null }];

    const res = await post({ tenantIds: [T1, T2], adminId: NOOR });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "1 picked shop no longer exists. Nothing was changed.", missing: [T2] });
    expect(methods("support_shop_owners")).toEqual([]);
    expect(logAdminActivityBatch).not.toHaveBeenCalled();
  });

  it("answers 500 and logs nothing when the write fails", async () => {
    answers.admin_users = [{ data: { user_id: NOOR, display_name: "Noor", email: null }, error: null }];
    answers.tenants = [{ data: [{ id: T1 }], error: null }];
    answers.support_shop_owners = [{ error: { message: "boom" } }];

    const res = await post({ tenantIds: [T1], adminId: NOOR });

    expect(res.status).toBe(500);
    expect(logAdminActivityBatch).not.toHaveBeenCalled();
  });
});

describe("GET /api/support/owner/bulk", () => {
  it("lists active support people with how many shops each owns, most first", async () => {
    answers.admin_users = [
      {
        data: [
          { user_id: NOOR, display_name: "Noor", email: null },
          { user_id: KARRAR, display_name: " ", email: "karrar@example.com" },
        ],
        error: null,
      },
    ];
    answers.support_shop_owners = [
      { data: null, error: null, count: 18 },
      { data: null, error: null, count: 41 },
    ];

    const res = await get();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      staff: [
        { id: KARRAR, name: "karrar@example.com", shops: 41 },
        { id: NOOR, name: "Noor", shops: 18 },
      ],
    });
    expect(calls).toContainEqual({ table: "support_shop_owners", method: "select", args: ["tenant_id", { count: "exact", head: true }] });
  });

  it("refuses support staff", async () => {
    state.role = "support_staff";
    expect((await get()).status).toBe(403);
  });

  it("answers 500 when a count fails", async () => {
    answers.admin_users = [{ data: [{ user_id: NOOR, display_name: "Noor", email: null }], error: null }];
    answers.support_shop_owners = [{ error: { message: "boom" } }];
    expect((await get()).status).toBe(500);
  });
});
