import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const REQ_ID = "44444444-4444-4444-8444-444444444444";
const TENANT = "33333333-3333-4333-8333-333333333333";
const PRESS = "99999999-9999-4999-8999-999999999999";

let receipt: { data: unknown; error: { message: string } | null };

const logAdminActionOnce = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminActionOnce }));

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
  logAdminActionOnce.mockClear();
  receipt = { data: { tenant_id: TENANT }, error: null };
});

describe("POST /api/wallet-topup-requests/[id]/question", () => {
  it.each(["wrong_amount", "unclear_photo", "not_found"])("logs that staff asked the shop about %s, on the shop, once per press", async (topic) => {
    const res = await post({ topic, request_id: PRESS });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    // repeat: true, so a press again with the same id writes only a row that was lost.
    expect(logAdminActionOnce.mock.calls.map((call) => call.slice(1))).toEqual([
      ["receipt_question", { requestId: PRESS, repeat: true, idKey: "press_id" }, { tenantId: TENANT, details: { request_id: REQ_ID, topic } }],
    ]);
  });

  it("answers 404 and logs nothing for a receipt that is not there", async () => {
    receipt = { data: null, error: null };
    expect((await post({ topic: "not_found", request_id: PRESS })).status).toBe(404);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it("is a 500 when the receipt cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    receipt = { data: null, error: { message: "connection lost" } };
    expect((await post({ topic: "not_found", request_id: PRESS })).status).toBe(500);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it.each([
    ["a topic not offered", { topic: "discount", request_id: PRESS }],
    ["no topic", { request_id: PRESS }],
    ["no press id (a page from before)", { topic: "not_found" }],
    ["no body", null],
  ])("refuses %s and logs nothing", async (_label, body) => {
    expect((await post(body)).status).toBe(400);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it("refuses a bad id and logs nothing", async () => {
    expect((await post({ topic: "not_found", request_id: PRESS }, "nope")).status).toBe(404);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });
});
