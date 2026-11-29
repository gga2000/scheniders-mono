import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub } from "@/lib/supabase-stub.test-data";

/*
 * A payment reminder from Needs money (money desk n2): staff opened WhatsApp
 * with it, and the console notes it on the shop's timeline as money_reminder
 * with its reason, once per press.
 */

const NOOR = "aaaaaaaa-0000-4000-8000-000000000002";
const TENANT = "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";
const PRESS = "44444444-4444-4444-8444-444444444444";

const admin = { user: { id: NOOR, email: "noor@fermi.iq" }, role: "support_staff" };
const requireAdminPermission = vi.fn(async () => admin);
vi.mock("@/lib/api-auth", () => ({ requireAdminPermission }));

const logAdminActionOnce = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminActionOnce }));

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { POST } = await import("./route");
const post = (body: unknown) =>
  POST(new NextRequest("http://admin.test/api/money-desk/reminder", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  stub = supabaseStub();
  stub.state.tables.tenants = [{ id: TENANT, business_name: "Kut Perfumes" }];
  logAdminActionOnce.mockClear();
  requireAdminPermission.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/money-desk/reminder", () => {
  it.each(["locked", "debt", "renewing_short", "running_low"])("notes a %s reminder on the shop, once per press", async (reason) => {
    const res = await post({ tenant_id: TENANT, reason, request_id: PRESS });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(logAdminActionOnce.mock.calls).toEqual([
      [admin, "money_reminder", { requestId: PRESS, repeat: true }, { tenantId: TENANT, details: { reason } }],
    ]);
  });

  it("answers 404 and notes nothing for a shop that is not there", async () => {
    stub.state.tables.tenants = [];
    expect((await post({ tenant_id: TENANT, reason: "debt", request_id: PRESS })).status).toBe(404);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it("is a 500 when the shop cannot be read", async () => {
    stub.state.failing.add("tenants");
    expect((await post({ tenant_id: TENANT, reason: "debt", request_id: PRESS })).status).toBe(500);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it.each([
    ["a reason not offered", { tenant_id: TENANT, reason: "discount", request_id: PRESS }],
    ["no press id (a page from before)", { tenant_id: TENANT, reason: "debt" }],
    ["a shop that is not an id", { tenant_id: "Kut", reason: "debt", request_id: PRESS }],
    ["no body", null],
  ])("refuses %s and notes nothing", async (_name, body) => {
    expect((await post(body)).status).toBe(400);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });
});
