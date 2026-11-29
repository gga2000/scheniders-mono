import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { AdminRole } from "@/types/admin";

/*
 * Staff approve a shop's Prime link (F-01, D-01). The approval goes through
 * approve_prime_link_request, which checks under one lock who else holds the
 * account: linking a second shop to it is for super admins only
 * (override_prime_link), and like a link the shop did not prove with its
 * WhatsApp code, it needs a written reason, which the staff log keeps.
 * Linking without the code an account a code can still reach is for super
 * admins too, and so is linking one whose codes are locked (wrong codes
 * typed ten times); support staff link that way only an account no code can
 * reach.
 */

const REQUEST = "5b0c9a52-7f3e-4c1a-9d2e-1a2b3c4d5e6f";
const TENANT = "22222222-2222-4222-8222-222222222222";
const STAFF = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
  role: "super_admin" as AdminRole,
  row: null as Record<string, unknown> | null,
  updates: [] as unknown[],
}));
const rpc = vi.fn();

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: async () => ({ user: { id: STAFF, email: "staff@example.com" }, role: state.role }),
}));
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    from: () => {
      // Every builder method chains: the read ends in maybeSingle, the new-account approval is awaited.
      const q = {
        select: () => q,
        eq: () => q,
        is: () => q,
        in: () => q,
        update: (payload: unknown) => (state.updates.push(payload), q),
        maybeSingle: async () => ({ data: state.row, error: null }),
        then: (resolve: (r: unknown) => void) => resolve({ data: [{ id: REQUEST }], error: null }),
      };
      return q;
    },
    rpc,
  }),
}));
const logAdminAction = vi.fn(async () => undefined);
vi.mock("@/lib/activity-logger", () => ({ logAdminAction }));

const { POST } = await import("./route");

const approve = (body: unknown) =>
  POST(new NextRequest(`http://admin.test/api/prime-link-requests/${REQUEST}`, { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: REQUEST }),
  });

beforeEach(() => {
  state.role = "super_admin";
  state.row = { tenant_id: TENANT, kind: "existing", outcome: "shared_account" };
  state.updates = [];
  rpc.mockReset();
  rpc.mockResolvedValue({ data: { success: true, shared: true, proven: false }, error: null });
  logAdminAction.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/prime-link-requests/[id]", () => {
  it("a super admin links a shared account with a reason, and the staff log keeps it", async () => {
    const res = await approve({ reason: "  Same owner, two branches: checked by phone with Ali  " });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("approve_prime_link_request", {
      _request_id: REQUEST,
      _shop_id: null,
      _approved_by: STAFF,
      _may_override: true,
      _reason: "Same owner, two branches: checked by phone with Ali",
    });
    expect(logAdminAction).toHaveBeenCalledWith(expect.anything(), "link_prime", {
      tenantId: TENANT,
      details: {
        request_id: REQUEST,
        picked_shop_id: null,
        shared: true,
        proven: false,
        code_locked: false,
        wrong_tries: 0,
        reason: "Same owner, two branches: checked by phone with Ali",
      },
    });
  });

  it("support staff cannot link an account whose codes are locked by wrong tries", async () => {
    state.role = "support_staff";
    state.row = { tenant_id: TENANT, kind: "existing", outcome: "code_locked" };
    rpc.mockResolvedValue({ data: { success: false, error: "code_locked", wrong_tries: 10 }, error: null });
    const res = await approve({ reason: "The shop says it is theirs" });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain("phoning the number on the Prime account");
    expect(rpc).toHaveBeenCalledWith("approve_prime_link_request", expect.objectContaining({ _may_override: false }));
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("a super admin links a locked account with a reason, and the log says it was locked", async () => {
    state.row = { tenant_id: TENANT, kind: "existing", outcome: "code_locked" };
    rpc.mockResolvedValue({ data: { success: true, shared: false, proven: false, code_locked: true, wrong_tries: 10 }, error: null });
    expect((await approve({ reason: "Phoned 07801112222: the owner confirmed this shop" })).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("approve_prime_link_request", expect.objectContaining({ _may_override: true }));
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.anything(),
      "link_prime",
      expect.objectContaining({ details: expect.objectContaining({ code_locked: true, wrong_tries: 10, proven: false }) }),
    );
  });

  it("support staff cannot share an account: the database is told so and refuses", async () => {
    state.role = "support_staff";
    rpc.mockResolvedValue({ data: { success: false, error: "shared_account" }, error: null });
    const res = await approve({ reason: "Looks fine to me" });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain("super admin");
    expect(rpc).toHaveBeenCalledWith("approve_prime_link_request", expect.objectContaining({ _may_override: false }));
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("support staff still approve an account nobody else holds, with the picked shop", async () => {
    state.role = "support_staff";
    rpc.mockResolvedValue({ data: { success: true, shared: false, proven: true }, error: null });
    expect((await approve({ shopId: 7 })).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("approve_prime_link_request", expect.objectContaining({ _shop_id: 7, _may_override: false, _reason: null }));
  });

  it("support staff cannot link without the code an account the shop can still prove", async () => {
    state.role = "support_staff";
    state.row = { tenant_id: TENANT, kind: "existing", outcome: "needs_code" };
    rpc.mockResolvedValue({ data: { success: false, error: "needs_code" }, error: null });
    const res = await approve({ reason: "The shop says it is theirs" });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain("Only a super admin can link it without the code");
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("an approval without the reason the database asks for is refused, and nothing is logged", async () => {
    rpc.mockResolvedValue({ data: { success: false, error: "reason_required" }, error: null });
    const res = await approve({});
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("Write why");
    expect(logAdminAction).not.toHaveBeenCalled();
  });

  it("refuses a reason too short or too long before asking the database", async () => {
    expect((await approve({ reason: " ok " })).status).toBe(400);
    expect((await approve({ reason: "x".repeat(501) })).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a new-account request is still approved for the cron to create, not linked here", async () => {
    state.row = { tenant_id: TENANT, kind: "new", outcome: "awaiting_approval" };
    expect((await approve({})).status).toBe(200);
    expect(state.updates).toEqual([{ approved_at: expect.any(String), approved_by: STAFF, outcome: null, checked_at: null }]);
    expect(rpc).not.toHaveBeenCalled();
  });
});
