import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub, SERVER_MAX_ROWS, type Row } from "@/lib/supabase-stub.test-data";

/*
 * The Health page asked four questions and read each answer as "data or an
 * empty list", so a failed read drew "0 shops, all healthy". It also read one
 * capped list of shops. A failed read now answers 500, and every list is read
 * to its last row.
 */

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "a", email: "a@b.co" }, role: "support_staff" }),
}));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const call = () => GET(new NextRequest("http://admin.test/api/health"));

const shop = (id: string, extra: Row = {}): Row => ({
  is_demo: false, is_prospect: false,
  id,
  business_name: `Shop ${id}`,
  plan: "starter",
  status: "active",
  city: "Baghdad",
  created_at: "2026-06-01T09:00:00Z",
  // As the database works it out: 5 for a shop with real orders in 30 days, 0 for none.
  staff_health_parts: { status: 15, wallet: 5, orders: 5 },
  ...extra,
});
const NO_ORDERS = { status: 15, wallet: -10, orders: 0 };

beforeEach(() => {
  // Mon 16 Nov 2026, 12:00 in Baghdad.
  vi.useFakeTimers({ now: new Date("2026-11-16T09:00:00Z"), toFake: ["Date"] });
  stub = supabaseStub();
  stub.state.tables.tenants = [
    shop("a"),
    shop("b", { status: "suspended", staff_health_parts: NO_ORDERS }),
    shop("c", { status: "trial", staff_health_parts: NO_ORDERS }),
  ];
  stub.state.tables.wallet = [
    { tenant_id: "a", balance_iqd: 40_000, threshold_iqd: 5_000 },
    { tenant_id: "b", balance_iqd: 1_000, threshold_iqd: 5_000 },
    { tenant_id: "c", balance_iqd: 0, threshold_iqd: 5_000 },
  ];
  // Two orders in the last 24 hours; the one a minute before the window is not counted.
  stub.state.tables.admin_order_facts = [
    { id: "o1", created_at: "2026-11-16T08:00:00Z" },
    { id: "o2", created_at: "2026-11-15T09:30:00Z" },
    { id: "o-old", created_at: "2026-11-15T08:59:00Z" },
  ];
  // Raw rows, the demo store's invented orders among them: never counted here.
  stub.state.tables.orders = [{ id: "o1" }, { id: "o2" }, { id: "demo-1" }, { id: "demo-2" }, { id: "demo-3" }];
  // The plan's counter: c's 9 must not hide that c has no real order.
  // No shop is locked unless a test says so.
  stub.state.functions.admin_locked_shops = () => ({ data: {}, error: null });
  stub.state.tables.usage_tracking = [
    { tenant_id: "a", year: 2026, month: 11, orders_count: 12, team_members_count: 2 },
    { tenant_id: "c", year: 2026, month: 11, orders_count: 9, team_members_count: 1 },
  ];
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/health", () => {
  it("counts the shops and names the ones at risk, worst first", async () => {
    const response = await call();
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.platformHealth).toEqual({
      totalTenants: 3,
      activeTenants: 1,
      trialTenants: 1,
      suspendedTenants: 1,
      ordersLast24h: 2,
    });
    expect(stub.tablesRead()).not.toContain("orders");
    expect(stub.callsTo("admin_order_facts.gte")).toEqual([["created_at", "2026-11-15T09:00:00.000Z"]]);
    // b: low balance 3 + no orders in 30 days 2 + suspended 2. c: low balance 3 + no orders 2.
    expect(body.riskIndicators.map((risk: Row) => [risk.tenant_id, risk.risk_score])).toEqual([
      ["b", 7],
      ["c", 5],
    ]);
    expect(body.riskIndicators[1].reasons).toEqual(["wallet_low", "no_orders"]);
    expect(stub.tablesRead()).not.toContain("usage_tracking");
    expect(body.lowBalanceWallets).toEqual([
      { tenant_id: "c", business_name: "Shop c", balance_iqd: 0, threshold_iqd: 5_000 },
      { tenant_id: "b", business_name: "Shop b", balance_iqd: 1_000, threshold_iqd: 5_000 },
    ]);
  });

  it("counts a paused trial among the trials, as Trials does", async () => {
    stub.state.tables.tenants = [
      shop("a"),
      shop("p", { status: "limited", restrictions: { status_before: "trial" } }),
      shop("q", { status: "limited", restrictions: { status_before: "active" } }),
      shop("c", { status: "trial" }),
    ];

    const body = await (await call()).json();

    expect(body.platformHealth.trialTenants).toBe(2);
    expect(body.platformHealth.activeTenants).toBe(1);
  });

  it("names a locked shop with why, though its status still reads trial or active", async () => {
    // a pays nothing this month; c's trial ended unpaid.
    stub.state.functions.admin_locked_shops = () => ({ data: { a: "unpaid", c: "trial_ended" }, error: null });

    const body = await (await call()).json();

    // a: locked 3 (enough alone). c: low balance 3 + no orders 2 + locked 3.
    expect(body.riskIndicators.map((risk: Row) => [risk.tenant_id, risk.risk_score, risk.reasons])).toEqual([
      ["c", 8, ["wallet_low", "no_orders", "locked_trial"]],
      ["b", 7, ["wallet_low", "no_orders", "on_hold"]],
      ["a", 3, ["locked_unpaid"]],
    ]);
  });

  it("names the owner's phone, the alert amount and today's last call, on the Baghdad day, in one read", async () => {
    stub.state.tables.tenants = [
      shop("b", { display_id: 100_200, contact_phone: " 07701234567 ", staff_health_parts: NO_ORDERS }),
      shop("c", { contact_phone: "  ", staff_health_parts: NO_ORDERS }),
    ];
    const rang = (id: string, tenant_id: string, admin_name: string, outcome: string, created_at: string) => ({ id, tenant_id, admin_name, outcome, created_at });
    stub.state.tables.support_calls = [
      rang("1", "b", "Noor", "no_answer", "2026-11-16T06:00:00Z"),
      rang("2", "b", "Karrar", "done", "2026-11-16T08:00:00Z"),
      // 23:59 the evening before in Baghdad: not today.
      rang("3", "c", "Noor", "done", "2026-11-15T20:59:00Z"),
    ];
    const [b, c] = (await (await call()).json()).riskIndicators;
    expect(b).toMatchObject({ display_id: 100_200, owner_phone: "07701234567", threshold_iqd: 5_000 });
    expect(b.called_today).toEqual({ by: "Karrar", outcome: "done", at: "2026-11-16T08:00:00Z" });
    expect(c).toMatchObject({ owner_phone: null, called_today: null });
    expect(stub.callsTo("support_calls.gte")).toContainEqual(["created_at", "2026-11-16T00:00:00+03:00"]);

    // 00:30 in Baghdad on the 17th, still the 16th in UTC: yesterday's marks are gone.
    vi.setSystemTime(new Date("2026-11-16T21:30:00Z"));
    expect((await (await call()).json()).riskIndicators[0].called_today).toBeNull();
  });

  it("answers 500, not an empty list, when the locked shops read fails", async () => {
    stub.state.functions.admin_locked_shops = () => ({ data: null, error: { message: "connection lost" } });
    expect((await call()).status).toBe(500);
  });

  it.each(["tenants", "wallet", "admin_order_facts", "support_calls"])(
    "answers 500, not zeros, when the %s read fails",
    async (table) => {
      stub.state.failing.add(table);
      const response = await call();
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "Failed to fetch health data" });
    },
  );

  it("reads the shops past the 1,000 rows one request returns", async () => {
    const many = SERVER_MAX_ROWS + 500;
    stub.state.tables.tenants = Array.from({ length: many }, (_, i) => shop(`s${i}`));
    stub.state.tables.wallet = Array.from({ length: many }, (_, i) => ({
      tenant_id: `s${i}`,
      balance_iqd: i === many - 1 ? 0 : 40_000,
      threshold_iqd: 5_000,
    }));

    const body = await (await call()).json();
    expect(body.platformHealth.totalTenants).toBe(many);
    // The one low wallet is row 1,500: a single capped read never saw it.
    expect(body.lowBalanceWallets.map((wallet: Row) => wallet.tenant_id)).toEqual([`s${many - 1}`]);
  });

  it("leaves cancelled shops, the demo store and prospect stores out of both lists", async () => {
    stub.state.tables.tenants.push(
      shop("gone", { status: "cancelled", staff_health_parts: NO_ORDERS }),
      shop("demo", { is_demo: true, staff_health_parts: NO_ORDERS }),
      shop("lead", { is_prospect: true, status: "trial", staff_health_parts: NO_ORDERS }),
    );
    for (const id of ["gone", "demo", "lead"]) stub.state.tables.wallet.push({ tenant_id: id, balance_iqd: 0, threshold_iqd: 5_000 });

    const body = await (await call()).json();
    expect(body.riskIndicators.map((risk: Row) => risk.tenant_id)).toEqual(["b", "c"]);
    // The demo and prospect wallets showed as "Unknown" with a Top Up link.
    expect(body.lowBalanceWallets.map((wallet: Row) => wallet.tenant_id)).toEqual(["c", "b"]);
  });

  it("puts a new shop in its Baghdad month", async () => {
    stub.state.tables.tenants = [
      // 00:30 on 1 Nov in Baghdad, still 31 Oct in UTC.
      shop("early", { created_at: "2026-10-31T21:30:00Z" }),
      shop("oct", { created_at: "2026-10-20T10:00:00Z" }),
      // 00:30 on 1 Oct in Baghdad.
      shop("oct-early", { created_at: "2026-09-30T21:30:00Z" }),
      shop("sep", { created_at: "2026-09-30T20:00:00Z" }),
    ];
    const body = await (await call()).json();
    expect(body.tenantGrowth).toEqual({ thisMonth: 1, lastMonth: 2 });
  });
});
