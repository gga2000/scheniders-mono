import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const REQ_ID = "44444444-4444-4444-8444-444444444444";
const TENANT = "33333333-3333-4333-8333-333333333333";

let receipt: { data: unknown; error: { message: string } | null };

const logAdminAction = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminAction }));

vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    from: () => {
      const q = { select: () => q, eq: () => q, maybeSingle: () => Promise.resolve(receipt) };
      return q;
    },
  }),
}));

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: vi.fn(async () => ({ user: { id: ADMIN_ID, email: "sara@fermi.iq" }, role: "support_staff" })),
}));

const { POST } = await import("./route");
const { requireAdminPermission } = await import("@/lib/api-auth");

function post(body: unknown, id = REQ_ID) {
  return POST(
    new NextRequest(`http://localhost/api/wallet-topup-requests/${id}/question`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  );
}

beforeEach(() => {
  logAdminAction.mockClear();
  receipt = { data: { tenant_id: TENANT }, error: null };
});

describe("POST /api/wallet-topup-requests/[id]/question", () => {
  it.each(["wrong_amount", "unclear_photo", "not_found"])("logs that staff asked the shop about %s, on the shop", async (topic) => {
    const res = await post({ topic });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(logAdminAction.mock.calls.map((call) => call.slice(1))).toEqual([
      ["receipt_question", { tenantId: TENANT, details: { request_id: REQ_ID, topic } }],
    ]);
  });

  it("answers 404 and logs nothing for a receipt that is not there", async () => {
    receipt = { data: null, error: null };
    expect((await post({ topic: "not_found" })).status).toBe(404);
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("is a 500 when the receipt cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    receipt = { data: null, error: { message: "connection lost" } };
    expect((await post({ topic: "not_found" })).status).toBe(500);
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it.each([
    ["a topic not offered", { topic: "discount" }],
    ["no topic", {}],
    ["no body", null],
  ])("refuses %s and logs nothing", async (_label, body) => {
    expect((await post(body)).status).toBe(400);
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("refuses a bad id and logs nothing", async () => {
    expect((await post({ topic: "not_found" }, "nope")).status).toBe(404);
    expect(logAdminAction).not.toHaveBeenCalled();
  });
});
