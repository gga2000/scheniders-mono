import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub } from "@/lib/supabase-stub.test-data";

/*
 * The Today tab (money desk r1): one Baghdad day's money from
 * admin_money_in_day, each staff row named. A day that is not one, or is
 * after today, is refused before the database.
 */

const ALI = "aaaaaaaa-0000-4000-8000-000000000001";
const NOOR = "aaaaaaaa-0000-4000-8000-000000000002";

const requireAdminPermission = vi.fn(async () => ({ user: { id: ALI, email: "ali@fermi.iq" }, role: "support_staff" }));
vi.mock("@/lib/api-auth", () => ({ requireAdminPermission }));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const call = (query = "") => GET(new NextRequest(`http://admin.test/api/money-desk/today${query}`));

const person = (id: string) => ({
  admin_user_id: id,
  receipts_count: 2,
  receipts_iqd: 18000,
  by_hand_count: 0,
  by_hand_iqd: 0,
  refused_count: 1,
  gifts_count: 1,
  gift_days: 7,
  gift_worth_iqd: 2100,
});

const day = (over: Record<string, unknown> = {}) => ({
  day: "2026-11-28",
  today: "2026-11-29",
  total_iqd: 18000,
  by_source: [{ source: "qi_card", count: 2, iqd: 18000 }],
  qi_test_reversed_iqd: 0,
  by_staff: [person(ALI), person(NOOR)],
  gifts: { count: 1, days: 7, worth_iqd: 2100 },
  refused_count: 1,
  above_receipt_iqd: 1000,
  waiting_now: 3,
  ...over,
});

beforeEach(() => {
  stub = supabaseStub();
  requireAdminPermission.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-29T10:00:00Z"));
  stub.state.tables.user_profiles = [{ id: ALI, display_name: "Ali", email: "ali@fermi.iq", avatar_url: null }];
  stub.state.functions.admin_money_in_day = () => ({ data: day(), error: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/money-desk/today", () => {
  it("reads the day asked for, each staff member by name", async () => {
    const res = await call("?day=2026-11-28");
    expect(res.status).toBe(200);
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(stub.state.rpcCalls).toEqual([{ fn: "admin_money_in_day", args: { _day: "2026-11-28" } }]);
    const body = await res.json();
    expect(body.by_staff.map((row: { name: string }) => row.name)).toEqual(["Ali", "Automatic"]);
    expect(body).toMatchObject({ day: "2026-11-28", total_iqd: 18000, above_receipt_iqd: 1000, waiting_now: 3 });
  });

  it("reads today, as the database counts it, when no day is given", async () => {
    await call();
    expect(stub.state.rpcCalls).toEqual([{ fn: "admin_money_in_day", args: {} }]);
  });

  it.each([
    ["a day after today", "2026-11-30", "Pick today or an earlier day"],
    ["a day not on the calendar", "2026-02-30", "That day is not on the calendar"],
    ["something that is not a day", "yesterday", "A day is written YYYY-MM-DD"],
  ])("refuses %s before the database", async (_name, typed, error) => {
    const res = await call(`?day=${typed}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(stub.state.rpcCalls).toEqual([]);
  });

  it("is a 500 when the database fails or answers what the console cannot read", async () => {
    stub.state.functions.admin_money_in_day = () => ({ data: null, error: { message: "function does not exist" } });
    expect((await call()).status).toBe(500);
    stub.state.functions.admin_money_in_day = () => ({ data: day({ by_source: [{ source: "cash", count: 1, iqd: 5 }] }), error: null });
    expect((await call()).status).toBe(500);
  });
});
