import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const REQ_ID = "44444444-4444-4444-8444-444444444444";
const TENANT = "33333333-3333-4333-8333-333333333333";
const PRESS = "99999999-9999-4999-8999-999999999999";

const rpc = vi.fn();
/** What the route reads before the claim: the receipt's shop, then the staff member's profile. */
let receipt: { data: unknown; error: { message: string } | null };
let profiles: { data: unknown; error: { message: string } | null };

function query(answer: () => { data: unknown; error: { message: string } | null }) {
  const q = {
    select: () => q,
    eq: () => q,
    in: () => Promise.resolve(answer()),
    maybeSingle: () => Promise.resolve(answer()),
  };
  return q;
}

const logAdminActionOnce = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminActionOnce }));

vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    rpc,
    from: (table: string) => query(() => (table === "user_profiles" ? profiles : receipt)),
  }),
}));

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: vi.fn(async () => ({ user: { id: ADMIN_ID, email: "sara@fermi.iq" }, role: "support_staff" })),
}));

const { POST } = await import("./route");
const { requireAdminPermission } = await import("@/lib/api-auth");

function post(body: unknown, id = REQ_ID) {
  return POST(
    new NextRequest(`http://localhost/api/wallet-topup-requests/${id}/claim`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  );
}

beforeEach(() => {
  rpc.mockReset();
  logAdminActionOnce.mockClear();
  receipt = { data: { tenant_id: TENANT }, error: null };
  profiles = { data: [{ id: ADMIN_ID, display_name: "Sara", email: "sara@fermi.iq", avatar_url: null }], error: null };
});

describe("POST /api/wallet-topup-requests/[id]/claim", () => {
  it("asks for check_payments", async () => {
    rpc.mockResolvedValue({ data: { success: true, claimed_name: "Sara", claimed_at: "2026-11-29T10:00:00Z" }, error: null });
    await post({ take_over: false, request_id: PRESS });
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
  });

  it("claims the receipt under the staff member's name and logs it on the shop", async () => {
    rpc.mockResolvedValue({ data: { success: true, claimed_name: "Sara", claimed_at: "2026-11-29T10:00:00Z" }, error: null });
    const res = await post({ take_over: false, request_id: PRESS });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, claimed_by: ADMIN_ID, claimed_name: "Sara", claimed_at: "2026-11-29T10:00:00Z" });
    expect(rpc).toHaveBeenCalledWith("admin_topup_claim", {
      _request_id: REQ_ID,
      _admin_id: ADMIN_ID,
      _admin_name: "Sara",
      _take_over: false,
    });
    expect(logAdminActionOnce.mock.calls.map((call) => call.slice(1))).toEqual([
      [
        "claim_topup_request",
        { requestId: PRESS, repeat: false, idKey: "press_id", sameSend: ["take_over_topup_request"] },
        { tenantId: TENANT, details: { request_id: REQ_ID } },
      ],
    ]);
  });

  it("names a staff member without a profile name by their email, as their steps do", async () => {
    profiles = { data: [{ id: ADMIN_ID, display_name: "  ", email: "sara@fermi.iq", avatar_url: null }], error: null };
    rpc.mockResolvedValue({ data: { success: true, claimed_name: "sara@fermi.iq", claimed_at: "2026-11-29T10:00:00Z" }, error: null });
    await post({ take_over: false, request_id: PRESS });
    expect(rpc).toHaveBeenCalledWith("admin_topup_claim", expect.objectContaining({ _admin_name: "sara@fermi.iq" }));
  });

  it("takes the receipt over and logs whom from", async () => {
    rpc.mockResolvedValue({
      data: { success: true, claimed_name: "Sara", claimed_at: "2026-11-29T10:10:00Z", previous_name: "Omar" },
      error: null,
    });
    expect((await post({ take_over: true, request_id: PRESS })).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_topup_claim", expect.objectContaining({ _take_over: true }));
    expect(logAdminActionOnce.mock.calls.map((call) => call.slice(1))).toEqual([
      [
        "take_over_topup_request",
        { requestId: PRESS, repeat: false, idKey: "press_id", sameSend: ["claim_topup_request"] },
        { tenantId: TENANT, details: { request_id: REQ_ID, previous_name: "Omar" } },
      ],
    ]);
  });

  it("on a press again while the staff member holds it, writes the row only if this press's row was lost", async () => {
    rpc.mockResolvedValue({ data: { success: true, repeat: true, claimed_name: "Sara", claimed_at: "2026-11-29T10:00:00Z" }, error: null });
    expect((await post({ take_over: false, request_id: PRESS })).status).toBe(200);
    // logAdminActionOnce looks for this press's row as either a claim or a take-over (lib/activity-logger.test.ts).
    expect(logAdminActionOnce.mock.calls.map((call) => call.slice(1))).toEqual([
      [
        "claim_topup_request",
        { requestId: PRESS, repeat: true, idKey: "press_id", sameSend: ["take_over_topup_request"] },
        { tenantId: TENANT, details: { request_id: REQ_ID } },
      ],
    ]);
  });

  it("answers 409 with the colleague's name when someone else is checking it", async () => {
    rpc.mockResolvedValue({
      data: { success: false, error: "claimed", claimed_name: "Omar", claimed_at: "2026-11-29T09:58:00Z" },
      error: null,
    });
    const res = await post({ take_over: false, request_id: PRESS });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "Omar is checking this receipt.",
      claimed_name: "Omar",
      claimed_at: "2026-11-29T09:58:00Z",
    });
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it("answers 409 for a receipt already decided", async () => {
    rpc.mockResolvedValue({ data: { success: false, error: "already_decided" }, error: null });
    const res = await post({ take_over: false, request_id: PRESS });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("This receipt was already decided.");
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it("answers 404 for a receipt that is not there, before the claim", async () => {
    receipt = { data: null, error: null };
    expect((await post({ take_over: false, request_id: PRESS })).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops with a 500 when the staff member's name cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    profiles = { data: null, error: { message: "connection lost" } };
    expect((await post({ take_over: false, request_id: PRESS })).status).toBe(500);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("is a 500 when the database answer cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: { claimed: "yes" }, error: null });
    expect((await post({ take_over: false, request_id: PRESS })).status).toBe(500);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it.each([
    ["no body", null],
    ["take_over as text", { take_over: "yes", request_id: PRESS }],
    ["take_over missing", { request_id: PRESS }],
    ["no press id (a page from before)", { take_over: false }],
  ])("refuses %s before touching the database", async (_label, body) => {
    expect((await post(body)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a bad id before touching the database", async () => {
    expect((await post({ take_over: false, request_id: PRESS }, "not-a-uuid")).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });
});
