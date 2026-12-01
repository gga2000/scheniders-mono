import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub } from "@/lib/supabase-stub.test-data";

/*
 * Revenue r2, r3: free days and credit above receipts are given away, and a
 * wallet below zero is fees earned but not paid. Revenue shows each beside
 * the fees of the same month and never adds them in, read apart from
 * /api/revenue so the fee numbers load before the function exists.
 */

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "a", email: "a@b.co" }, role: "support_staff" }),
}));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const call = () => GET(new NextRequest("http://admin.test/api/revenue/given-away"));

const month = (key: string, over: Record<string, number> = {}) => ({
  month: key,
  gifts: 0,
  free_days: 0,
  free_days_worth_iqd: 0,
  above_receipt_count: 0,
  above_receipt_iqd: 0,
  ...over,
});

const TWELVE = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

beforeEach(() => {
  stub = supabaseStub();
  vi.spyOn(console, "error").mockImplementation(() => {});
  stub.state.functions.admin_given_away_months = () => ({
    data: {
      months: TWELVE.map((key) =>
        key === "2026-11"
          ? month(key, { gifts: 2, free_days: 10, free_days_worth_iqd: 3000, above_receipt_count: 1, above_receipt_iqd: 5000 })
          : month(key),
      ),
      owed_now_iqd: 3450,
      owed_shops: 1,
    },
    error: null,
  });
});

describe("GET /api/revenue/given-away", () => {
  it("reads the database's months and keeps the six Revenue shows, named as the fees are", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(stub.state.rpcCalls.map((c) => c.fn)).toEqual(["admin_given_away_months"]);
    expect(stub.tablesRead()).toEqual([]);
    expect(body.months.map((m: { month: string }) => m.month)).toEqual([
      "Jun 2026",
      "Jul 2026",
      "Aug 2026",
      "Sep 2026",
      "Oct 2026",
      "Nov 2026",
    ]);
    expect(body.months.at(-1)).toEqual({
      month: "Nov 2026",
      gifts: 2,
      freeDays: 10,
      freeDaysWorthIqd: 3000,
      aboveReceiptCount: 1,
      aboveReceiptIqd: 5000,
    });
  });

  it("says what shops below zero still owe", async () => {
    const body = await (await call()).json();
    expect(body).toMatchObject({ owedNowIqd: 3450, owedShops: 1 });
  });

  it("answers 500 when the function is not there yet", async () => {
    delete stub.state.functions.admin_given_away_months;
    const res = await call();
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Failed to load what was given away");
  });

  it("answers 500 on an answer of the wrong shape, never numbers made up", async () => {
    stub.state.functions.admin_given_away_months = () => ({ data: { months: "none" }, error: null });
    expect((await call()).status).toBe(500);
  });
});
