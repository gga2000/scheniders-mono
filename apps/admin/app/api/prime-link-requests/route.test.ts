import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/*
 * The staff queue of open Prime link requests names, for each one, the other
 * shops already on the same Prime account (F-01), so staff see who holds it
 * before approving, and the shops that typed wrong codes for it in the last
 * day, with whether those lock its codes (D-01), and the phone on the Prime
 * account by its last two digits only (TI-R3-02).
 */

const A = "5b0c9a52-7f3e-4c1a-9d2e-1a2b3c4d5e6f";
const B = "6c1d0b63-8a4f-4d2b-8e3f-2b3c4d5e6f70";
const OTHER = "33333333-3333-4333-8333-333333333333";

const state = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], selected: "" }));
const rpc = vi.fn();

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: "staff-1" }, role: "support_staff" }),
}));
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    from: () => {
      const q = {
        select: (columns: string) => ((state.selected = columns), q),
        is: () => q,
        order: () => q,
        limit: async () => ({ data: state.rows, error: null }),
      };
      return q;
    },
    rpc,
  }),
}));

const { GET } = await import("./route");
const get = () => GET(new NextRequest("http://admin.test/api/prime-link-requests"));

beforeEach(() => {
  state.rows = [
    { id: A, tenant_id: "t-a", prime_login_id: "07701234567", outcome: "shared_account", code_verified_login: null, code_phone: "07809998867" },
    { id: B, tenant_id: "t-b", prime_login_id: "aa1000", outcome: "needs_review", code_verified_login: null, code_phone: null },
  ];
  rpc.mockReset();
  rpc.mockImplementation(async (name: string) =>
    name === "prime_link_request_holders"
      ? {
          data: [
            { request_id: A, tenant_id: OTHER, business_name: "متجر نور", slug: "noor", how: "linked" },
            { request_id: A, tenant_id: "t-c", business_name: null, slug: "c-shop", how: "asked" },
          ],
          error: null,
        }
      : {
          data: [
            { request_id: B, tenant_id: "t-b", business_name: "Owner", slug: "owner", wrong: 2, account_locked: true },
            { request_id: B, tenant_id: "t-w", business_name: "W", slug: "w", wrong: 8, account_locked: true },
          ],
          error: null,
        },
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/prime-link-requests", () => {
  it("attaches the other shops on each request's Prime account, and whether the shop proved it", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { requests: { id: string; holders: unknown[] }[] };
    expect(rpc).toHaveBeenCalledWith("prime_link_request_holders", { _request_ids: [A, B] });
    expect(state.selected).toContain("code_verified_login");
    expect(body.requests.find((r) => r.id === A)?.holders).toEqual([
      { tenant_id: OTHER, business_name: "متجر نور", slug: "noor", how: "linked" },
      { tenant_id: "t-c", business_name: null, slug: "c-shop", how: "asked" },
    ]);
    expect(body.requests.find((r) => r.id === B)?.holders).toEqual([]);
  });

  it("names the shops that typed wrong codes for each account, most first, and whether they lock it", async () => {
    const body = (await (await get()).json()) as { requests: { id: string; wrong_tries: unknown[]; code_locked: boolean }[] };
    expect(rpc).toHaveBeenCalledWith("prime_link_request_wrong_tries", { _request_ids: [A, B] });
    expect(body.requests.find((r) => r.id === B)).toMatchObject({
      code_locked: true,
      wrong_tries: [
        { tenant_id: "t-w", business_name: "W", slug: "w", wrong: 8 },
        { tenant_id: "t-b", business_name: "Owner", slug: "owner", wrong: 2 },
      ],
    });
    expect(body.requests.find((r) => r.id === A)).toMatchObject({ code_locked: false, wrong_tries: [] });
  });

  it("shows the phone on the Prime account by its last two digits only, and never sends it whole", async () => {
    const res = await get();
    const text = await res.text();
    expect(state.selected).toContain("code_phone");
    expect(text).not.toContain("07809998867");
    expect(text).not.toContain("9998");
    expect(text).not.toContain('"code_phone"');
    const body = JSON.parse(text) as { requests: { id: string; code_phone_masked: string | null }[] };
    expect(body.requests.find((r) => r.id === A)?.code_phone_masked).toBe("07•• ••• ••67");
    expect(body.requests.find((r) => r.id === B)?.code_phone_masked).toBeNull();
  });

  it("a failed wrong-tries read fails the list rather than hiding a locked account", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "prime_link_request_holders" ? { data: [], error: null } : { data: null, error: { message: "boom" } },
    );
    expect((await get()).status).toBe(500);
  });

  it("an empty queue asks nothing more", async () => {
    state.rows = [];
    expect(await (await get()).json()).toEqual({ requests: [] });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a failed holders read fails the list rather than hiding who holds an account", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    expect((await get()).status).toBe(500);
  });
});
