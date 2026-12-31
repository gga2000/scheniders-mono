import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const rpc = vi.fn();
const permission = vi.fn();
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/api-auth", () => ({ requireAdminPermission: (_request: unknown, action: string) => permission(action) }));

const { GET } = await import("./route");
const { POST } = await import("./mark/route");

const ID = "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e";
const person = {
  id: ID,
  phone: "07701234567",
  shop_name: "ليالي",
  sells: ["perfume"],
  last_seen_at: "2026-12-31T08:00:00Z",
  messaged_at: null,
  messaged_by_email: null,
  came_back: false,
  tenant_id: null,
};
const read = () => GET(new NextRequest("http://admin.test/api/trials/unfinished"));
const mark = (body: unknown) =>
  POST(new NextRequest("http://admin.test/api/trials/unfinished/mark", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockReset();
  permission.mockReset().mockResolvedValue({ user: { id: "staff-1" }, role: "support_staff" });
});

describe("people who left the sign-up", () => {
  it("are listed for a login that answers support", async () => {
    rpc.mockResolvedValue({ data: [person], error: null });
    expect(await (await read()).json()).toEqual({ people: [person] });
    expect(permission).toHaveBeenCalledWith("handle_support");
  });

  it("are never an empty list when the read failed or came back misshapen", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect((await read()).status).toBe(500);
    rpc.mockResolvedValue({ data: [{ ...person, sells: null }], error: null });
    expect((await read()).status).toBe(500);
  });

  it("are marked in the name of the signed-in staff member", async () => {
    rpc.mockResolvedValue({ data: { success: true }, error: null });
    expect((await mark({ id: ID, mark: "messaged", _admin_user_id: "someone-else" })).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_signup_start_mark", { _id: ID, _mark: "messaged", _admin_user_id: "staff-1" });
    rpc.mockResolvedValue({ data: { success: false, error: "not_found" }, error: null });
    expect((await mark({ id: ID, mark: "dismissed" })).status).toBe(404);
  });

  it("neither read nor marked without the permission, nor marked with something unknown", async () => {
    expect((await mark({ id: ID, mark: "deleted" })).status).toBe(400);
    permission.mockResolvedValue(NextResponse.json({ error: "no" }, { status: 403 }));
    expect((await read()).status).toBe(403);
    expect((await mark({ id: ID, mark: "messaged" })).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });
});
