import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const REQ_ID = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";

const rpc = vi.fn();

vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => ({ rpc }) }));

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: vi.fn(async () => ({ user: { id: ADMIN_ID, email: "sara@fermi.iq" }, role: "support_staff" })),
}));

const { POST } = await import("./route");
const { requireAdminPermission } = await import("@/lib/api-auth");

function post(body: unknown, id = REQ_ID) {
  return POST(
    new NextRequest(`http://localhost/api/wallet-topup-requests/${id}/transfer-number`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  );
}

const REPEAT = {
  id: OTHER,
  tenant_id: OTHER,
  display_id: 100012,
  business_name: "Basra Shoes",
  amount_iqd: 25000,
  outcome: "approved",
  created_at: "2026-11-27T09:00:00Z",
  same_shop: false,
};

beforeEach(() => {
  rpc.mockReset();
});

describe("POST /api/wallet-topup-requests/[id]/transfer-number", () => {
  it("saves the number as typed for the database to clean, and answers with the other receipts that carry it", async () => {
    rpc.mockResolvedValue({ data: { success: true, transfer_no: "445566", repeats: [REPEAT] }, error: null });
    const res = await post({ transfer_no: "٤٤٥ ٥٦٦" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, transfer_no: "445566", repeats: [REPEAT] });
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(rpc).toHaveBeenCalledWith("admin_topup_set_transfer_no", {
      _request_id: REQ_ID,
      _admin_id: ADMIN_ID,
      _transfer_no: "٤٤٥ ٥٦٦",
    });
  });

  it("clears the number when staff send it empty", async () => {
    rpc.mockResolvedValue({ data: { success: true, transfer_no: null, repeats: [] }, error: null });
    const res = await post({ transfer_no: "" });
    expect(await res.json()).toEqual({ ok: true, transfer_no: null, repeats: [] });
  });

  it.each([
    ["bad_number", 400, "A transfer number is 4 to 40 letters and digits"],
    ["already_decided", 409, "This receipt was already decided."],
    ["not_found", 404, "Receipt not found"],
    ["repeat_needs_super_admin", 403, "This number is on a receipt that was already credited. Only a super admin can change it."],
  ])("turns the database's %s into %i", async (code, status, words) => {
    rpc.mockResolvedValue({ data: { success: false, error: code }, error: null });
    const res = await post({ transfer_no: "12" });
    expect(res.status).toBe(status);
    expect((await res.json()).error).toBe(words);
  });

  it("answers 500 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: null, error: { message: "connection lost" } });
    expect((await post({ transfer_no: "445566" })).status).toBe(500);
  });

  it.each([
    ["a number as a number", { transfer_no: 445566 }],
    ["text over 80 characters", { transfer_no: "1".repeat(81) }],
    ["no body", null],
  ])("refuses %s before touching the database", async (_label, body) => {
    expect((await post(body)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a bad id before touching the database", async () => {
    expect((await post({ transfer_no: "445566" }, "nope")).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });
});
