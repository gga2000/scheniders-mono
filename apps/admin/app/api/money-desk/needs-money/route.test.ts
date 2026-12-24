import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub } from "@/lib/supabase-stub.test-data";

/*
 * Needs money (money desk n1): the shops admin_shops_needing_money lists,
 * each last reminder named by the staff member who sent it. Staff who check
 * payments read it; a failed or unreadable answer is a 500, never an empty
 * list that would say no shop needs money.
 */

const NOOR = "aaaaaaaa-0000-4000-8000-000000000002";

const requireAdminPermission = vi.fn(async () => ({ user: { id: NOOR, email: "noor@fermi.iq" }, role: "support_staff" }));
vi.mock("@/lib/api-auth", () => ({ requireAdminPermission }));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const call = () => GET(new NextRequest("http://admin.test/api/money-desk/needs-money"));

const row = (over: Record<string, unknown> = {}) => ({
  tenant_id: "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d",
  display_id: 100095,
  business_name: "Kut Perfumes",
  contact_phone: "07701234567",
  status: "active",
  plan: "starter",
  price_iqd: 9000,
  balance_iqd: -3450,
  owed_iqd: 3450,
  short_iqd: 3450,
  daily_spend_iqd: 120,
  renews_at: "2026-12-03T05:00:00+00:00",
  renewal_off: false,
  on_trial: false,
  lock_reason: null,
  lock_since: null,
  reasons: ["debt"],
  debt_since: "2026-11-26T10:00:00+00:00",
  pending_receipt_iqd: 9000,
  last_topup: { at: "2026-11-20T10:00:00+00:00", amount_iqd: 25000 },
  last_reminder: null,
  ...over,
});

beforeEach(() => {
  stub = supabaseStub();
  requireAdminPermission.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  stub.state.tables.user_profiles = [{ id: NOOR, display_name: "Noor", email: "noor@fermi.iq", avatar_url: null }];
});

describe("GET /api/money-desk/needs-money", () => {
  it("lists the shops in the database's order, each last reminder with who sent it", async () => {
    stub.state.functions.admin_shops_needing_money = () => ({
      data: {
        checked_at: "2026-11-29T17:00:00+00:00",
        shops: [
          row({ last_reminder: { at: "2026-11-29T16:40:00+00:00", admin_user_id: NOOR, actor_email: "noor@fermi.iq" } }),
          row({ tenant_id: "7d4e6d9b-eaf5-42f9-abd1-a8afee593d9d", reasons: ["running_low"], last_reminder: { at: "2026-11-28T09:00:00+00:00", admin_user_id: null, actor_email: "sara@fermi.iq" } }),
          row({ tenant_id: "8d4e6d9b-eaf5-42f9-abd1-a8afee593d9d", reasons: ["locked", "debt"] }),
        ],
      },
      error: null,
    });

    const res = await call();
    expect(res.status).toBe(200);
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(stub.state.rpcCalls.map((c) => c.fn)).toEqual(["admin_shops_needing_money", "admin_shop_stop_facts"]);
    // One call for all the shops, never one per shop.
    expect(stub.state.rpcCalls[1]?.args).toEqual({ _tenants: ["6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d", "7d4e6d9b-eaf5-42f9-abd1-a8afee593d9d", "8d4e6d9b-eaf5-42f9-abd1-a8afee593d9d"] });
    const body = await res.json();
    expect(body.checked_at).toBe("2026-11-29T17:00:00+00:00");
    expect(body.shops.map((shop: { reasons: string[]; last_reminder: unknown }) => [shop.reasons, shop.last_reminder])).toEqual([
      [["debt"], { at: "2026-11-29T16:40:00+00:00", by: "Noor" }],
      [["running_low"], { at: "2026-11-28T09:00:00+00:00", by: "sara@fermi.iq" }],
      [["locked", "debt"], null],
    ]);
    expect(body.shops[0]).toMatchObject({ contact_phone: "07701234567", pending_receipt_iqd: 9000, owed_iqd: 3450 });
  });

  it("answers an empty list when no shop needs money", async () => {
    stub.state.functions.admin_shops_needing_money = () => ({ data: { checked_at: "2026-11-29T17:00:00+00:00", shops: [] }, error: null });
    const res = await call();
    expect(await res.json()).toEqual({ checked_at: "2026-11-29T17:00:00+00:00", shops: [] });
    expect(stub.tablesRead()).toEqual([]);
  });

  it("is a 500 when the database fails or answers what the console cannot read", async () => {
    stub.state.functions.admin_shops_needing_money = () => ({ data: null, error: { message: "function does not exist" } });
    expect((await call()).status).toBe(500);
    stub.state.functions.admin_shops_needing_money = () => ({ data: { checked_at: "x", shops: [row({ reasons: ["discount"] })] }, error: null });
    expect((await call()).status).toBe(500);
  });

  it("is a 500 when the names cannot be read, rather than naming no one", async () => {
    stub.state.functions.admin_shops_needing_money = () => ({
      data: { checked_at: "x", shops: [row({ last_reminder: { at: "2026-11-29T16:40:00+00:00", admin_user_id: NOOR, actor_email: null } })] },
      error: null,
    });
    stub.state.failing.add("user_profiles");
    expect((await call()).status).toBe(500);
  });
});
