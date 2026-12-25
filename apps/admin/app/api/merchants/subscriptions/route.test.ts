import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub, type Row } from "@/lib/supabase-stub.test-data";

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "a", email: "a@b.co" }, role: "support_staff" }),
}));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const call = (query = "") => GET(new NextRequest(`http://admin.test/api/merchants/subscriptions${query}`));

const NOOR = "00000000-0000-0000-0000-00000000000a";

const shop = (n: number, extra: Row = {}): Row => ({
  id: `shop-${n}`,
  code: String(100_000 + n),
  name: `Shop ${n}`,
  slug: `shop-${n}`,
  plan: "growth",
  city: "Baghdad",
  phone: "07701234567",
  state: "paying",
  due_at: "2026-12-30T09:00:00+00:00",
  trial_ends_at: null,
  renews_at: "2026-12-30T09:00:00+00:00",
  auto_renew: true,
  pending_plan: null,
  plan_price_iqd: 25_000,
  wallet_iqd: 60_000,
  short_iqd: 0,
  lock_since: null,
  paying_since: "2026-11-30T09:00:00+00:00",
  paid_now: true,
  created_at: "2026-11-20T09:00:00+00:00",
  orders_30d: 12,
  fees_30d: 660,
  order_sparkline: [0, 1, 2],
  last_order_at: null,
  email: "owner@example.test",
  logo_url: null,
  orders_total: 40,
  products: 6,
  team_members: 2,
  prime_linked: false,
  lock_orders_left: null,
  last_seen_at: "2026-12-12T09:00:00+00:00",
  owner_admin_id: null,
  last_call: null,
  ...extra,
});

const answer = {
  total: 2,
  all: 2,
  counts: { paying: 1, unpaid_locked: 1 },
  bar: {
    shops: 2,
    paying: 1,
    new_paying_30d: 1,
    plan_prices_iqd: 25_000,
    fees_30d_iqd: 660,
    renews_7d: 0,
    renews_7d_short: 0,
    locked: 1,
    trials: 0,
    trials_ending: 0,
  },
  shops: [shop(1, { state: "unpaid_locked", owner_admin_id: NOOR }), shop(2)],
};

beforeEach(() => {
  stub = supabaseStub();
  vi.spyOn(console, "error").mockImplementation(() => {});
  stub.state.functions.admin_subscription_desk = () => ({ data: answer, error: null });
  stub.state.tables.user_profiles = [{ id: NOOR, display_name: "Noor", email: "noor@fermi.iq", avatar_url: null }];
});

describe("GET /api/merchants/subscriptions", () => {
  it("answers the bar, the counts and the page, each shop with its staff member's name", async () => {
    const res = await call();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.counts).toEqual(answer.counts);
    expect(body.bar.paying).toBe(1);
    expect(body.shops.map((s: Row) => [s.id, s.state, s.owner_name])).toEqual([
      ["shop-1", "unpaid_locked", "Noor"],
      ["shop-2", "paying", null],
    ]);
    expect(stub.state.rpcCalls).toEqual([
      { fn: "admin_subscription_desk", args: { _state: null, _search: null, _plan: null, _limit: 50, _offset: 0 } },
      // One call for the whole page, never one per shop.
      { fn: "admin_shop_stop_facts", args: { _tenants: ["shop-1", "shop-2"] } },
    ]);
  });

  it("gives each shop what its stop day is made of, and still lists the shops when that read fails", async () => {
    const facts = {
      tenant_id: "shop-2", status: "active", paused: false, paused_until: null, billed: true, locked: false, trial_ends_at: null, subscription_status: "active",
      period_end: "2026-12-27T09:00:00Z", auto_renew: true, wallet_iqd: 21_000, charge_iqd: 25_000, daily_fees_iqd: null,
    };
    stub.state.functions.admin_shop_stop_facts = () => ({ data: [facts], error: null });
    expect((await (await call()).json()).shops.map((s: Row) => s.stop_facts)).toEqual([null, facts]);

    stub.state.functions.admin_shop_stop_facts = () => ({ data: null, error: { message: "function does not exist" } });
    const res = await call();
    expect(res.status).toBe(200);
    expect((await res.json()).shops.map((s: Row) => s.stop_facts)).toEqual([null, null]);
  });

  it("passes the state, the plan, the trimmed search and the page to the database", async () => {
    await call("?state=renew_short&plan=starter&search=%20noor%20&page=3");
    expect(stub.state.rpcCalls[0]?.args).toEqual({ _state: "renew_short", _search: "noor", _plan: "starter", _limit: 50, _offset: 100 });
  });

  it("refuses a state or a plan it does not know, and asks the database nothing", async () => {
    expect((await call("?state=broke")).status).toBe(400);
    expect((await call("?plan=gold")).status).toBe(400);
    expect((await call("?page=0")).status).toBe(400);
    expect(stub.state.rpcCalls).toEqual([]);
  });

  it("answers 500 when the read fails or comes back in a shape it cannot read: never an empty list", async () => {
    stub.state.functions.admin_subscription_desk = () => ({ data: null, error: { message: "connection lost" } });
    expect((await call()).status).toBe(500);

    stub.state.functions.admin_subscription_desk = () => ({ data: { ...answer, shops: [{ id: "shop-1" }] }, error: null });
    expect((await call()).status).toBe(500);

    stub.state.functions.admin_subscription_desk = () => ({ data: { ...answer, shops: [shop(1, { state: "rich" })] }, error: null });
    expect((await call()).status).toBe(500);
  });
});
