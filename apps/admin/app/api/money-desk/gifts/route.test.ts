import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub } from "@/lib/supabase-stub.test-data";

/*
 * The Give tab (money desk g3, g4): one shop by its number with its gifts,
 * and the latest gifts across shops, each named by the staff member who gave
 * it, never by an id.
 */

const ALI = "aaaaaaaa-0000-4000-8000-000000000001";
const TENANT = "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";

const requireAdminPermission = vi.fn(async () => ({ user: { id: ALI, email: "ali@fermi.iq" }, role: "support_staff" }));
vi.mock("@/lib/api-auth", () => ({ requireAdminPermission }));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const call = (query = "") => GET(new NextRequest(`http://admin.test/api/money-desk/gifts${query}`));

const gift = (over: Record<string, unknown> = {}) => ({
  id: "g1",
  kind: "trial_days",
  days: 7,
  worth_iqd: 2100,
  until: "2026-12-06T05:00:00+00:00",
  created_at: "2026-11-29T09:00:00+00:00",
  created_by: ALI,
  reason: "Asked on the phone",
  actor_email: "ali@fermi.iq",
  ...over,
});

const shop = {
  tenant_id: TENANT,
  display_id: 100095,
  business_name: "Kut Perfumes",
  status: "trial",
  paused: false,
  plan: "starter",
  price_iqd: 9000,
  price_by_kind: { trial_days: 9000, month_days: 9000, free_unlock: 9000, paid_month: 9000 },
  is_demo: false,
  is_prospect: false,
  trial_ends_at: "2026-12-06T05:00:00+00:00",
  sub_status: "trialing",
  current_period_end: "2026-12-06T05:00:00+00:00",
  auto_renew: true,
  balance_iqd: 0,
  lock_reason: null,
  gifts: [gift()],
};

beforeEach(() => {
  stub = supabaseStub();
  requireAdminPermission.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  stub.state.tables.user_profiles = [{ id: ALI, display_name: "Ali", email: "ali@fermi.iq", avatar_url: null }];
  stub.state.functions.admin_gift_desk = (args) => ({
    data: {
      shop: args._display_id === 100095 ? shop : null,
      searched: args._display_id ?? null,
      recent: [
        { ...gift({ id: "g2", created_by: null, actor_email: "sara@fermi.iq" }), tenant_id: TENANT, display_id: 100095, business_name: "Kut Perfumes" },
      ],
    },
    error: null,
  });
});

describe("GET /api/money-desk/gifts", () => {
  it("finds a shop by its number, with its gifts and the staff reason, named by who gave them", async () => {
    const res = await call("?number=%23100095");
    expect(res.status).toBe(200);
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(stub.state.rpcCalls).toEqual([{ fn: "admin_gift_desk", args: { _display_id: 100095 } }]);
    const body = await res.json();
    expect(body.shop.gifts).toEqual([
      { id: "g1", kind: "trial_days", days: 7, worth_iqd: 2100, until: "2026-12-06T05:00:00+00:00", created_at: "2026-11-29T09:00:00+00:00", reason: "Asked on the phone", by: "Ali" },
    ]);
    expect(body.recent[0]).toMatchObject({ id: "g2", by: "sara@fermi.iq", business_name: "Kut Perfumes" });
    expect(JSON.stringify(body)).not.toContain(ALI);
  });

  it("says no shop has a number it does not know, and still lists the latest gifts", async () => {
    const body = await (await call("?number=999")).json();
    expect(body).toMatchObject({ shop: null, searched: 999 });
    expect(body.recent).toHaveLength(1);
  });

  it("lists only the latest gifts with no number", async () => {
    const body = await (await call()).json();
    expect(stub.state.rpcCalls).toEqual([{ fn: "admin_gift_desk", args: {} }]);
    expect(body.shop).toBeNull();
  });

  it("refuses a number that is not one, before the database", async () => {
    const res = await call("?number=Kut");
    expect(res.status).toBe(400);
    expect(stub.state.rpcCalls).toEqual([]);
  });

  it("is a 500 when the database fails or answers what the console cannot read", async () => {
    stub.state.functions.admin_gift_desk = () => ({ data: null, error: { message: "function does not exist" } });
    expect((await call("?number=100095")).status).toBe(500);
    stub.state.functions.admin_gift_desk = () => ({ data: { shop: null, searched: null, recent: [{ ...gift({ kind: "discount" }), tenant_id: TENANT, display_id: 1, business_name: null }] }, error: null });
    expect((await call()).status).toBe(500);
  });
});
