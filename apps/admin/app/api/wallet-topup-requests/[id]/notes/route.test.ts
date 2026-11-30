import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const REQ_ID = "44444444-4444-4444-8444-444444444444";
const PRESS = "55555555-5555-4555-8555-555555555555";
const NOTE_ID = "66666666-6666-4666-8666-666666666666";

const rpc = vi.fn();
let profiles: { data: unknown; error: { message: string } | null };

const logAdminAction = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminAction }));

vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    rpc,
    from: () => {
      const q = { select: () => q, in: () => Promise.resolve(profiles) };
      return q;
    },
  }),
}));

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: vi.fn(async () => ({ user: { id: ADMIN_ID, email: "sara@fermi.iq" }, role: "support_staff" })),
}));

const { POST } = await import("./route");
const { requireAdminPermission } = await import("@/lib/api-auth");
const { PAGE_OUT_OF_DATE } = await import("@/lib/staff-reason");

function post(body: unknown, id = REQ_ID) {
  return POST(
    new NextRequest(`http://localhost/api/wallet-topup-requests/${id}/notes`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  );
}

const NOTE = { id: NOTE_ID, admin_name: "Sara", body: "Asked Qi to confirm", created_at: "2026-11-29T10:00:00Z" };

beforeEach(() => {
  rpc.mockReset();
  logAdminAction.mockClear();
  profiles = { data: [{ id: ADMIN_ID, display_name: "Sara", email: "sara@fermi.iq", avatar_url: null }], error: null };
});

describe("POST /api/wallet-topup-requests/[id]/notes", () => {
  it("saves the note under the staff member's name with the press's id, trimmed", async () => {
    rpc.mockResolvedValue({ data: { success: true, repeat: false, note: NOTE }, error: null });
    const res = await post({ body: "  Asked Qi to confirm  ", request_id: PRESS });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ note: NOTE });
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(rpc).toHaveBeenCalledWith("admin_topup_add_note", {
      _request_id: REQ_ID,
      _admin_id: ADMIN_ID,
      _admin_name: "Sara",
      _body: "Asked Qi to confirm",
      _client_request_id: PRESS,
    });
  });

  it("writes no staff log row: the note names its author", async () => {
    rpc.mockResolvedValue({ data: { success: true, repeat: false, note: NOTE }, error: null });
    await post({ body: "Asked Qi to confirm", request_id: PRESS });
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("answers a press again after a lost answer with the first note, marked duplicate", async () => {
    rpc.mockResolvedValue({ data: { success: true, repeat: true, note: NOTE }, error: null });
    const res = await post({ body: "Asked Qi to confirm", request_id: PRESS });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ note: NOTE, duplicate: true });
  });

  it("tells a tab that reused an id to reload", async () => {
    rpc.mockResolvedValue({ data: { success: false, error: "request_reused" }, error: null });
    const res = await post({ body: "Asked Qi", request_id: PRESS });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(PAGE_OUT_OF_DATE);
  });

  it("tells a tab from before request ids to reload", async () => {
    const res = await post({ body: "Asked Qi" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(PAGE_OUT_OF_DATE);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["not_found", 404],
    ["bad_note", 400],
    ["admin_required", 422],
  ])("turns the database's %s into %i", async (code, status) => {
    rpc.mockResolvedValue({ data: { success: false, error: code }, error: null });
    expect((await post({ body: "Asked Qi", request_id: PRESS })).status).toBe(status);
  });

  it.each([
    ["an empty note", { body: "   ", request_id: PRESS }],
    ["a note over 500 characters", { body: "x".repeat(501), request_id: PRESS }],
    ["no body", null],
  ])("refuses %s before touching the database", async (_label, body) => {
    expect((await post(body)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("is a 500 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: null, error: { message: "timeout" } });
    expect((await post({ body: "Asked Qi", request_id: PRESS })).status).toBe(500);
  });

  it("refuses a bad id before touching the database", async () => {
    expect((await post({ body: "Asked Qi", request_id: PRESS }, "nope")).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });
});
