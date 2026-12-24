import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub } from "@/lib/supabase-stub.test-data";

/*
 * The Activity page. Its filter sent action names the console never writes,
 * so a filtered page was always empty; it now sends a kind of step. Rows
 * written in the same instant could repeat or vanish between pages, and the
 * Shop column showed ids because no shop name was read.
 */

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "a", email: "a@b.co" }, role: "support_staff" }),
}));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const call = (params = "") => GET(new NextRequest(`http://admin.test/api/activity?${params}`));

beforeEach(() => {
  stub = supabaseStub();
  stub.state.tables.admin_activity_logs = [
    { id: "l1", action: "status_change", created_at: "2026-11-16T10:00:00Z", tenant_id: "s1", tenant: { business_name: "Kawkab" } },
    { id: "l2", action: "export_data", created_at: "2026-11-16T09:00:00Z", tenant_id: null, tenant: null },
  ];
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/activity", () => {
  it("filters by a kind of step, as one database filter", async () => {
    const res = await call("kind=support");

    expect(res.status).toBe(200);
    expect(stub.callsTo("admin_activity_logs.or")).toEqual([["action.like.support_*"]]);
  });

  it("refuses a kind it does not know, and reads nothing", async () => {
    const res = await call("kind=login");

    expect(res.status).toBe(400);
    expect(stub.tablesRead()).toEqual([]);
  });

  it("refuses a shop id that is not an id, and reads nothing", async () => {
    const res = await call("tenant_id=abc");

    expect(res.status).toBe(400);
    expect(stub.tablesRead()).toEqual([]);
  });

  it("orders by time, then by id, so a page boundary never skips or repeats a step", async () => {
    await call();

    expect(stub.callsTo("admin_activity_logs.order")).toEqual([
      ["created_at", { ascending: false }],
      ["id", { ascending: false }],
    ]);
  });

  it("names the shop of each step", async () => {
    const { logs } = await (await call()).json();

    expect(logs.map((log: { id: string; business_name: string | null }) => [log.id, log.business_name])).toEqual([
      ["l1", "Kawkab"],
      ["l2", null],
    ]);
    expect(logs[0]).not.toHaveProperty("tenant");
  });

  it("counts the whole log for the Activity page, which pages by the total", async () => {
    await call("limit=50");
    expect(stub.callsTo("admin_activity_logs.select")[0][1]).toEqual({ count: "exact" });
  });

  it("does not count the log for the bell, which asks every minute and shows no total", async () => {
    const res = await call("limit=20&count=none");
    expect(stub.callsTo("admin_activity_logs.select")[0][1]).toBeUndefined();
    const body = await res.json();
    expect(body.total).toBeNull();
    expect(body.logs).toHaveLength(2);
  });
  /*
   * Round 25 data new 2: Activity named a staff step by its email (or
   * "system"), while the Merchants badge and the shop's timeline named the
   * same row by the person's name (or "Automatic").
   */
  it("names each step as the Merchants badge and the shop's timeline do", async () => {
    stub.state.tables.admin_activity_logs = [
      { id: "l1", action: "support_reached_out", created_at: "2026-11-16T10:00:00Z", tenant_id: "s1", admin_user_id: "u-ali", admin_label: null, actor_email: "ali@x.co", tenant: null },
      { id: "l2", action: "status_change", created_at: "2026-11-16T09:00:00Z", tenant_id: "s1", admin_user_id: null, admin_label: "system", actor_email: null, tenant: null },
      { id: "l3", action: "status_change", created_at: "2026-11-16T08:00:00Z", tenant_id: "s1", admin_user_id: "u-noor", admin_label: null, actor_email: "noor@x.co", tenant: null },
    ];
    stub.state.tables.user_profiles = [
      { id: "u-ali", display_name: " Ali ", email: "ali@x.co", avatar_url: null },
      { id: "u-noor", display_name: null, email: "noor@x.co", avatar_url: null },
    ];

    const { logs } = await (await call()).json();

    expect(logs.map((log: { actor: string }) => log.actor)).toEqual(["Ali", "Automatic", "noor@x.co"]);
    expect(stub.callsTo("user_profiles.in")).toEqual([["id", ["u-ali", "u-noor"]]]);
  });

  it("fails the page when the names cannot be read, rather than name every step by email", async () => {
    stub.state.tables.admin_activity_logs = [
      { id: "l1", action: "support_reached_out", created_at: "2026-11-16T10:00:00Z", tenant_id: "s1", admin_user_id: "u-ali", admin_label: null, actor_email: "ali@x.co", tenant: null },
    ];
    stub.state.failing.add("user_profiles");

    expect((await call()).status).toBe(500);
  });

  it("reads no names for a page with no staff steps", async () => {
    await call();
    expect(stub.tablesRead()).not.toContain("user_profiles");
  });

  describe("by person, shop and day (board idea 14)", () => {
    const ALI = "00000000-0000-4000-8000-000000000001";
    const NOOR = "00000000-0000-4000-8000-000000000003";
    const KARRAR = "00000000-0000-4000-8000-000000000004";
    const SHOP = "10000000-0000-4000-8000-000000000007";
    const step = (id: string, over: Record<string, unknown> = {}) => ({
      id, action: "status_change", details: null, created_at: "2026-11-16T10:00:00Z", tenant_id: SHOP, admin_user_id: NOOR, admin_label: null, actor_email: null, tenant: null, ...over,
    });
    const ids = async (params: string) => (await (await call(params)).json()).logs.map((log: { id: string }) => log.id);

    beforeEach(() => {
      stub.state.tables.user_profiles = [
        { id: NOOR, display_name: "Noor", email: "noor@x.co", avatar_url: null },
        { id: KARRAR, display_name: "Karrar", email: "karrar@x.co", avatar_url: null },
      ];
      stub.state.tables.tenants = [{ id: SHOP, business_name: "Kawkab", display_id: 100187 }];
    });

    it("lists one person's own steps, as their Team page does, and counts only those", async () => {
      stub.state.tables.admin_activity_logs = [step("noor"), step("ali", { admin_user_id: ALI }), step("system", { admin_user_id: null })];
      const body = await (await call(`staff_id=${NOOR}`)).json();
      expect([body.logs.map((l: { id: string }) => l.id), body.total]).toEqual([["noor"], 1]);
      expect(stub.callsTo("admin_activity_logs.filter")).toEqual([["action", "not.in", "(mention_in_note,support_view_end)"]]);
    });

    it("holds whole Baghdad days: 00:00 of the first to 23:59 of the last", async () => {
      stub.state.tables.admin_activity_logs = [
        step("before", { created_at: "2026-11-15T20:59:59Z" }),
        step("first minute", { created_at: "2026-11-15T21:00:00Z" }),
        step("last minute", { created_at: "2026-11-16T20:59:59Z" }),
        step("after", { created_at: "2026-11-16T21:00:00Z" }),
      ];
      // The stub compares text: the bounds are what matters here.
      await call("date_from=2026-11-16&date_to=2026-11-16");
      const [[, from]] = stub.callsTo("admin_activity_logs.gte");
      const [[, until]] = stub.callsTo("admin_activity_logs.lt");
      const inside = stub.state.tables.admin_activity_logs.filter(
        (row) => Date.parse(String(row.created_at)) >= Date.parse(String(from)) && Date.parse(String(row.created_at)) < Date.parse(String(until)),
      );
      expect(inside.map((row) => row.id)).toEqual(["first minute", "last minute"]);
    });

    it("refuses a person or a day it cannot read, and reads nothing", async () => {
      for (const bad of ["staff_id=noor", "date_from=2026-02-30", "date_to=today"]) expect((await call(bad)).status).toBe(400);
      expect(stub.tablesRead()).toEqual([]);
    });

    it("pages the filtered log, and opens page 1 when the link's page is past its end", async () => {
      stub.state.tables.admin_activity_logs = [1, 2, 3].map((n) => step(`n${n}`, { created_at: `2026-11-16T10:0${n}:00Z` })).concat(step("ali", { admin_user_id: ALI }));
      expect(await ids(`staff_id=${NOOR}&limit=2&page=2`)).toEqual(["n1"]);
      const past = await (await call(`staff_id=${NOOR}&limit=2&page=9`)).json();
      expect([past.logs.length, past.total, past.page]).toEqual([2, 3, 1]);
    });

    it("names the shop filtered by even when it has no steps, and says when there is none", async () => {
      stub.state.tables.admin_activity_logs = [];
      expect((await (await call(`tenant_id=${SHOP}`)).json()).shop).toEqual({ id: SHOP, business_name: "Kawkab", display_id: 100187 });
      expect((await (await call(`tenant_id=${ALI}`)).json()).shop).toBeNull();
      expect(await (await call()).json()).not.toHaveProperty("shop");
    });

    it("names a moved lead's old and new owner", async () => {
      stub.state.tables.admin_activity_logs = [
        step("moved", { action: "reassign_lead", details: { merchant_name: "Kawkab", from: null, to: KARRAR } }),
        step("gone", { action: "reassign_lead", created_at: "2026-11-16T09:00:00Z", details: { from: ALI, to: NOOR } }),
      ];
      const { logs } = await (await call()).json();
      expect(logs[0].details).toMatchObject({ from_name: null, to_name: "Karrar" });
      // An old owner whose profile is gone gets no name, not a wrong one.
      expect(logs[1].details).not.toHaveProperty("from_name");
      expect(logs[1].details.to_name).toBe("Noor");
    });

    it("hides a colleague's task title from support staff under every filter", async () => {
      stub.state.tables.admin_activity_logs = [step("task", { action: "staff_task_given", details: { task_id: "t", title: "Private words", to: KARRAR } })];
      for (const filter of ["", `staff_id=${NOOR}`, `tenant_id=${SHOP}`, "kind=staff", "date_from=2026-11-16"]) {
        const text = await (await call(filter)).text();
        expect(text).toContain("staff_task_given");
        expect(text).not.toContain("Private words");
      }
    });
  });
});
