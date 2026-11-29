import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const REQ_ID = "44444444-4444-4444-8444-444444444444";
const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER = "55555555-5555-4555-8555-555555555555";
const PRESS = "99999999-9999-4999-8999-999999999999";

const rpc = vi.fn();
let receipt: { data: unknown; error: { message: string } | null };

const logAdminActionOnce = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminActionOnce }));

vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    rpc,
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
  logAdminActionOnce.mockClear();
  receipt = { data: { tenant_id: TENANT }, error: null };
});

describe("POST /api/wallet-topup-requests/[id]/transfer-number", () => {
  it("saves the number as typed for the database to clean, and answers with the other receipts that carry it", async () => {
    rpc.mockResolvedValue({ data: { success: true, transfer_no: "445566", repeats: [REPEAT] }, error: null });
    const res = await post({ transfer_no: "٤٤٥ ٥٦٦", request_id: PRESS });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, transfer_no: "445566", repeats: [REPEAT] });
    expect(requireAdminPermission).toHaveBeenCalledWith(expect.anything(), "check_payments");
    expect(rpc).toHaveBeenCalledWith("admin_topup_set_transfer_no", {
      _request_id: REQ_ID,
      _admin_id: ADMIN_ID,
      _transfer_no: "٤٤٥ ٥٦٦",
    });
  });

  it("logs the number on the shop, with how many other receipts carry it", async () => {
    rpc.mockResolvedValue({ data: { success: true, transfer_no: "445566", repeats: [REPEAT, { ...REPEAT, same_shop: true }] }, error: null });
    await post({ transfer_no: "445566", request_id: PRESS });
    // Once per press: a save again with the same id writes only a row that was lost.
    expect(logAdminActionOnce.mock.calls.map((call) => call.slice(1))).toEqual([
      [
        "set_transfer_number",
        { requestId: PRESS, repeat: true, idKey: "press_id" },
        {
          tenantId: TENANT,
          details: { request_id: REQ_ID, transfer_no: "445566", same_number_receipts: 2, other_shop_receipts: 1 },
        },
      ],
    ]);
  });

  it("clears the number when staff send it empty", async () => {
    rpc.mockResolvedValue({ data: { success: true, transfer_no: null, repeats: [] }, error: null });
    const res = await post({ transfer_no: "", request_id: PRESS });
    expect(await res.json()).toEqual({ ok: true, transfer_no: null, repeats: [] });
    expect(logAdminActionOnce).toHaveBeenCalledWith(
      expect.anything(),
      "set_transfer_number",
      expect.anything(),
      expect.objectContaining({ details: expect.objectContaining({ transfer_no: null }) }),
    );
  });

  it.each([
    ["bad_number", 400, "A transfer number is 4 to 40 letters and digits"],
    ["already_decided", 409, "This receipt was already decided."],
    ["not_found", 404, "Receipt not found"],
  ])("turns the database's %s into %i and logs nothing", async (code, status, words) => {
    rpc.mockResolvedValue({ data: { success: false, error: code }, error: null });
    const res = await post({ transfer_no: "12", request_id: PRESS });
    expect(res.status).toBe(status);
    expect((await res.json()).error).toBe(words);
    expect(logAdminActionOnce).not.toHaveBeenCalled();
  });

  it("answers 404 for a receipt that is not there, before saving", async () => {
    receipt = { data: null, error: null };
    expect((await post({ transfer_no: "445566", request_id: PRESS })).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops before saving when the receipt cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    receipt = { data: null, error: { message: "connection lost" } };
    expect((await post({ transfer_no: "445566", request_id: PRESS })).status).toBe(500);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["a number as a number", { transfer_no: 445566 }],
    ["text over 80 characters", { transfer_no: "1".repeat(81) }],
    ["no press id (a page from before)", { transfer_no: "445566" }],
    ["no body", null],
  ])("refuses %s before touching the database", async (_label, body) => {
    expect((await post(body)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a bad id before touching the database", async () => {
    expect((await post({ transfer_no: "445566", request_id: PRESS }, "nope")).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });
});
