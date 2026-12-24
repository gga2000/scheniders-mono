import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/*
 * The merchant detail "recent orders" list selected customer_phone, total_iqd
 * and items_count. The orders table has none of those (phone, price, items), so
 * PostgREST rejected the query and the section always showed an error.
 */

let role: "super_admin" | "support_staff" = "super_admin";
vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "admin-1", email: "a@b.co" }, role }),
}));

const selectSpy = vi.fn();
const rows = [
  { id: "o1", customer_name: "A", customer_phone: "07701234412", total_iqd: 34750, status: "new", is_return: false, created_at: "", updated_at: "", items: [{ n: 1 }, { n: 2 }] },
  { id: "o2", customer_name: "B", customer_phone: null, total_iqd: 1000, status: "new", is_return: null, created_at: "", updated_at: "", items: null },
  { id: "o3", customer_name: "C", customer_phone: null, total_iqd: -44750, status: "in_transit", is_return: true, created_at: "", updated_at: "", items: [] },
];
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: (cols: string) => {
        selectSpy(cols);
        const chain = {
          eq: () => chain,
          order: () => chain,
          limit: () => Promise.resolve({ data: rows, error: null }),
        };
        return chain;
      },
    }),
  }),
}));

const { GET } = await import("./route");

const call = () =>
  GET(new NextRequest("http://admin.test/api/merchants/22222222-2222-4222-8222-222222222222/orders"), { params: Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" }) });

beforeEach(() => {
  role = "super_admin";
  selectSpy.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/merchants/[id]/orders", () => {
  it("selects only columns that exist on orders, aliasing phone and price", async () => {
    await call();
    const cols = (selectSpy.mock.calls[0][0] as string).split(",").map((c) => c.trim());
    expect(cols).toContain("customer_phone:phone");
    expect(cols).toContain("total_iqd:price");
    expect(cols).toContain("items");
    for (const bad of ["customer_phone", "total_iqd", "items_count"]) expect(cols).not.toContain(bad);
  });

  it("derives items_count from the items array and does not leak the array", async () => {
    const res = await call();
    const body = (await res.json()) as { orders: Record<string, unknown>[] };
    expect(body.orders[0].items_count).toBe(2);
    expect(body.orders[1].items_count).toBe(0);
    expect(body.orders[0]).not.toHaveProperty("items");
    expect(body.orders[0].total_iqd).toBe(34750);
  });

  // Security audit, 24 Dec: support staff read every shop's customer phones here in full.
  it("half hides customer phones from support staff, and shows them to a super admin", async () => {
    const phones = async () => ((await (await call()).json()) as { orders: { customer_phone: string | null }[] }).orders.map((o) => o.customer_phone);
    expect(await phones()).toEqual(["07701234412", null, null]);
    role = "support_staff";
    expect(await phones()).toEqual(["0770 ••• 4412", null, null]);
  });

  // Round 19: a refund order read as a sale. The route says which orders are refunds.
  it("says which orders are refunds, an unmarked old row being a sale", async () => {
    const res = await call();
    const body = (await res.json()) as { orders: Record<string, unknown>[] };
    expect((selectSpy.mock.calls[0][0] as string).split(",").map((c) => c.trim())).toContain("is_return");
    expect(body.orders.map((o) => o.is_return)).toEqual([false, false, true]);
  });
});
