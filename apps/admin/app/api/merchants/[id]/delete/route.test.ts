import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { supabaseStub } from "@/lib/supabase-stub.test-data";

/*
 * Delete a shop for good (Ali, 3 Dec 2026). GET reads what goes for the
 * dialog; POST deletes, then removes the shop's files. The guard, the typed
 * number, the blocks and the money tick are proven in route-permissions.test
 * and lib/shop-delete.test; this is the route's own part.
 */

const TENANT = "33333333-3333-4333-8333-333333333333";
const ACTOR = { id: "11111111-1111-4111-8111-111111111111", email: "boss@example.com" };

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: async () => ({ user: ACTOR, role: "super_admin" }),
}));
const sentry = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/nextjs", () => sentry);
const files = vi.hoisted(() => ({ removeDeletedShopFiles: vi.fn() }));
vi.mock("@/lib/shop-delete-files", () => files);

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET, POST } = await import("./route");
const params = { params: Promise.resolve({ id: TENANT }) };
const post = (body: unknown) =>
  POST(
    new NextRequest(`http://admin.test/api/merchants/${TENANT}/delete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    params,
  );

const COUNTS = { orders: 1, products: 2, customers: 1, team: 1, logins_go: 1, logins_stay: 0, files: 6 };
const DELETED = {
  success: true,
  repeat: false,
  shop_number: 100166,
  shop_name: "فخارة",
  counts: { ...COUNTS, logins_removed: 1, logins_kept: 0 },
  forced: false,
  logins_kept: [],
};
const BODY = { confirm_number: 100166, reason: "test shop", force: false };

beforeEach(() => {
  stub = supabaseStub();
  stub.state.functions.admin_delete_shop = () => ({ data: DELETED, error: null });
  files.removeDeletedShopFiles.mockReset();
  files.removeDeletedShopFiles.mockResolvedValue({ removed: 6, left: 0, stuck: 0 });
  sentry.captureException.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/merchants/[id]/delete", () => {
  it("deletes the shop as the staff member who asked, then removes its files", async () => {
    const res = await post(BODY);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      repeat: false,
      shop_number: 100166,
      shop_name: "فخارة",
      counts: DELETED.counts,
      forced: false,
      files: { removed: 6, left: 0 },
    });
    expect(stub.state.rpcCalls).toEqual([
      {
        fn: "admin_delete_shop",
        args: { _tenant_id: TENANT, _confirm_number: 100166, _reason: "test shop", _force: false, _admin_user_id: ACTOR.id },
      },
    ]);
    expect(files.removeDeletedShopFiles).toHaveBeenCalledWith(stub.client, { tenantId: TENANT, limit: 1000 });
  });

  it("says the shop is gone even when its files could not be removed now, and tells Sentry", async () => {
    files.removeDeletedShopFiles.mockRejectedValue(new Error("storage is down"));
    const res = await post(BODY);
    expect(res.status).toBe(200);
    expect((await res.json()).files).toBeNull();
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
  });

  it("counts files that wait for a person as left", async () => {
    files.removeDeletedShopFiles.mockResolvedValue({ removed: 4, left: 1, stuck: 1 });
    expect((await (await post(BODY)).json()).files).toEqual({ removed: 4, left: 2 });
  });

  it("passes on a refusal and touches no files", async () => {
    stub.state.functions.admin_delete_shop = () => ({ data: { success: false, error: "wrong_number" }, error: null });
    const res = await post(BODY);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "The shop number you typed is not this shop's. Nothing was deleted" });
    expect(files.removeDeletedShopFiles).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...BODY, reason: "..." }],
    [{ ...BODY, confirm_number: "100166" }],
    [{ ...BODY, force: undefined }],
    [{ reason: "test shop", force: false }],
  ])("refuses a body it cannot use, before the database: %o", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(stub.state.rpcCalls).toEqual([]);
  });

  it("answers 404 for an id that names no shop, before the database", async () => {
    const res = await POST(
      new NextRequest("http://admin.test/api/merchants/nope/delete", { method: "POST", body: JSON.stringify(BODY) }),
      { params: Promise.resolve({ id: "nope" }) },
    );
    expect(res.status).toBe(404);
    expect(stub.state.rpcCalls).toEqual([]);
  });

  it("answers 500 when the database fails", async () => {
    stub.state.functions.admin_delete_shop = () => ({ data: null, error: { message: "canceling statement due to statement timeout" } });
    expect((await post(BODY)).status).toBe(500);
    expect(files.removeDeletedShopFiles).not.toHaveBeenCalled();
  });
});

describe("GET /api/merchants/[id]/delete", () => {
  const get = () => GET(new NextRequest(`http://admin.test/api/merchants/${TENANT}/delete`), params);

  it("reads what goes as the staff member who asked", async () => {
    stub.state.functions.admin_shop_delete_preview = () => ({
      data: {
        success: true,
        shop: { id: TENANT, number: 100166, name: "فخارة", slug: "fkhara", plan: "starter", status: "trial", created_at: null, owner_email: null, owner_phone: null },
        block: null,
        counts: COUNTS,
        money: { paid_in_iqd: 0, fees_iqd: 0, wallet_iqd: 0, receipts_approved: 0, card_payments: 0 },
        money_moved: false,
      },
      error: null,
    });
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ shop: { number: 100166 }, counts: COUNTS, money_moved: false });
    expect(stub.state.rpcCalls).toEqual([{ fn: "admin_shop_delete_preview", args: { _tenant_id: TENANT, _admin_user_id: ACTOR.id } }]);
  });

  it("says a shop that is gone is not found", async () => {
    stub.state.functions.admin_shop_delete_preview = () => ({ data: { success: false, error: "not_found" }, error: null });
    expect((await get()).status).toBe(404);
  });
});
