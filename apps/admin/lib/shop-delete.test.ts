import { describe, expect, it } from "vitest";
import { supabaseStub, type Row } from "@/lib/supabase-stub.test-data";
import type { createAdminClient } from "./admin-supabase";
import { canConfirmDelete, deleteShop, readDeleteBlock, readShopDeletePreview, typedShopNumber } from "./shop-delete";

/*
 * Delete a shop for good (Ali, 3 Dec 2026, option A). The database decides
 * and refuses; these read its answers, and say each refusal in words.
 */

const TENANT = "33333333-3333-4333-8333-333333333333";
const ACTOR = { id: "11111111-1111-4111-8111-111111111111", email: "boss@example.com" };

const COUNTS = { orders: 1, products: 2, customers: 1, team: 1, logins_go: 1, logins_stay: 0, files: 6 };
const MONEY = { paid_in_iqd: 0, fees_iqd: 0, wallet_iqd: 0, receipts_approved: 0, card_payments: 0 };
const PREVIEW: Row = {
  success: true,
  shop: {
    id: TENANT,
    number: 100166,
    name: "فخارة",
    slug: "fkhara",
    plan: "starter",
    status: "trial",
    created_at: "2026-11-29T10:00:00+00:00",
    owner_email: "owner@shop.iq",
    owner_phone: "07701234567",
  },
  block: null,
  counts: COUNTS,
  money: MONEY,
  money_moved: false,
};

type Admin = ReturnType<typeof createAdminClient>;

/** A client whose function `fn` answers `data` (or `error`), and the calls it got. */
function answering(fn: string, data: unknown, error: { code?: string; message: string } | null = null) {
  const stub = supabaseStub();
  stub.state.functions[fn] = () => ({ data, error });
  return { state: stub.state, client: stub.client as unknown as Admin };
}

describe("readShopDeletePreview", () => {
  it("reads what goes as the super admin who asked, and drops the success flag", async () => {
    const stub = answering("admin_shop_delete_preview", PREVIEW);
    const result = await readShopDeletePreview(stub.client, TENANT, ACTOR);
    expect(stub.state.rpcCalls).toEqual([{ fn: "admin_shop_delete_preview", args: { _tenant_id: TENANT, _admin_user_id: ACTOR.id } }]);
    expect(result).toEqual({ ok: true, preview: { shop: PREVIEW.shop, block: null, counts: COUNTS, money: MONEY, money_moved: false } });
  });

  it("says a shop that is gone is not found", async () => {
    const stub = answering("admin_shop_delete_preview", { success: false, error: "not_found" });
    expect(await readShopDeletePreview(stub.client, TENANT, ACTOR)).toEqual({ ok: false, status: 404, error: "Merchant not found" });
  });

  it("fails out loud on an answer it cannot read, or a refused call", async () => {
    await expect(readShopDeletePreview(answering("admin_shop_delete_preview", { ...PREVIEW, counts: { orders: "1" } }).client, TENANT, ACTOR)).rejects.toThrow();
    await expect(
      readShopDeletePreview(answering("admin_shop_delete_preview", null, { code: "42501", message: "not a super admin" }).client, TENANT, ACTOR),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("deleteShop", () => {
  const DELETED = {
    success: true,
    repeat: false,
    shop_number: 100166,
    shop_name: "فخارة",
    counts: { ...COUNTS, logins_removed: 1, logins_kept: 0 },
    forced: false,
    logins_kept: [],
  };

  it("sends the typed number, the reason and the tick, under the staff member's own id", async () => {
    const stub = answering("admin_delete_shop", DELETED);
    const result = await deleteShop(stub.client, TENANT, 100166, "test shop", false, ACTOR);
    expect(stub.state.rpcCalls).toEqual([
      {
        fn: "admin_delete_shop",
        args: { _tenant_id: TENANT, _confirm_number: 100166, _reason: "test shop", _force: false, _admin_user_id: ACTOR.id },
      },
    ]);
    expect(result).toEqual({
      ok: true,
      deleted: { repeat: false, shop_number: 100166, shop_name: "فخارة", counts: DELETED.counts, forced: false },
    });
  });

  it("gives a second press the first answer, marked as a repeat", async () => {
    const stub = answering("admin_delete_shop", { ...DELETED, repeat: true });
    expect(await deleteShop(stub.client, TENANT, 100166, "test shop", false, ACTOR)).toMatchObject({ ok: true, deleted: { repeat: true } });
  });

  it.each([
    [{ error: "wrong_number" }, 409, "The shop number you typed is not this shop's. Nothing was deleted"],
    [{ error: "needs_force", money: MONEY }, 409, 'This shop moved real money. Tick "I know. Delete it anyway" to delete it'],
    [{ error: "blocked", block: "demo" }, 403, "The demo store is never deleted"],
    [{ error: "blocked", block: "internal" }, 403, "A shop on the internal plan is never deleted"],
    [{ error: "blocked", block: "kept" }, 403, "This shop is kept on purpose and is never deleted"],
    [{ error: "not_found" }, 404, "Merchant not found"],
  ])("says the refusal %o in words", async (refusal, status, error) => {
    const stub = answering("admin_delete_shop", { success: false, ...refusal });
    expect(await deleteShop(stub.client, TENANT, 100166, "test shop", true, ACTOR)).toEqual({ ok: false, status, error });
  });

  it("fails out loud on a refusal it has no words for", async () => {
    const stub = answering("admin_delete_shop", { success: false, error: "something_new" });
    await expect(deleteShop(stub.client, TENANT, 100166, "test shop", false, ACTOR)).rejects.toThrow();
  });
});

describe("readDeleteBlock", () => {
  it.each(["demo", "internal", "kept", null])("reads %s", async (block) => {
    const stub = answering("shop_delete_block", block);
    expect(await readDeleteBlock(stub.client, TENANT)).toBe(block);
    expect(stub.state.rpcCalls).toEqual([{ fn: "shop_delete_block", args: { _tenant_id: TENANT } }]);
  });

  it("fails out loud on a block it does not know, so no button shows by mistake", async () => {
    await expect(readDeleteBlock(answering("shop_delete_block", "other").client, TENANT)).rejects.toThrow();
  });
});

describe("the red button", () => {
  const ready = { typed: "100166", shopNumber: 100166, reasonOk: true, moneyMoved: false, forced: false };

  it("waits for the full shop number, with or without its #", () => {
    expect(canConfirmDelete(ready)).toBe(true);
    expect(canConfirmDelete({ ...ready, typed: " #100166 " })).toBe(true);
    expect(canConfirmDelete({ ...ready, typed: "10016" })).toBe(false);
    expect(canConfirmDelete({ ...ready, typed: "100167" })).toBe(false);
    expect(canConfirmDelete({ ...ready, typed: "" })).toBe(false);
  });

  it("waits for a reason", () => {
    expect(canConfirmDelete({ ...ready, reasonOk: false })).toBe(false);
  });

  it("waits for the extra tick on a shop that moved real money", () => {
    expect(canConfirmDelete({ ...ready, moneyMoved: true })).toBe(false);
    expect(canConfirmDelete({ ...ready, moneyMoved: true, forced: true })).toBe(true);
  });

  it("reads only digits as a number", () => {
    expect(typedShopNumber("100166")).toBe(100166);
    expect(typedShopNumber("1e5")).toBeNull();
    expect(typedShopNumber("100,166")).toBeNull();
    expect(typedShopNumber("-100166")).toBeNull();
  });
});
