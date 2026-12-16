import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/* The top search (package 4, idea 23): phones are hidden in the database for everyone but a super admin. */

let role: "super_admin" | "support_staff";
let calls: Array<{ name: string; args: Record<string, unknown> }>;
let answer: { data: unknown; error: { message: string } | null };

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "me" }, role }),
}));
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      return answer;
    },
  }),
}));

const nothing = { query: "x", phone_search: false, shops: [], orders: [], orders_more: false, customers: [] };

const { GET } = await import("./route");
const find = (q: string) => GET(new NextRequest(`http://admin.test/api/find?q=${encodeURIComponent(q)}`));

beforeEach(() => {
  role = "support_staff";
  calls = [];
  answer = { data: nothing, error: null };
});

describe("GET /api/find", () => {
  it("hides phones for support staff", async () => {
    expect((await find("0780781")).status).toBe(200);
    expect(calls[0]).toEqual({ name: "admin_find", args: { _query: "0780781", _mask: true, _limit: 20 } });
  });

  it("shows full phones to a super admin", async () => {
    role = "super_admin";
    await find("0780781");
    expect(calls[0]?.args._mask).toBe(false);
  });

  it("refuses a search under 2 characters without asking the database", async () => {
    expect((await find(" a ")).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("cuts a long search to 80 characters", async () => {
    await find("9".repeat(200));
    expect(String(calls[0]?.args._query)).toHaveLength(80);
  });

  it("answers 500 when the search fails, never an empty result", async () => {
    answer = { data: null, error: { message: "timeout" } };
    expect((await find("100012")).status).toBe(500);
  });
});
