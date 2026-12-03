import { z } from "zod";
import type { createAdminClient } from "./admin-supabase";
import type { StaffActor } from "./billing-lock-tools";

/*
 * Delete a shop for good (Ali, 3 Dec 2026, option A). The database does the
 * whole delete in one transaction and refuses what must not go
 * (20261203215253_staff_delete_shop.sql): the demo store, the internal plan
 * and the shops in staff_shop_delete_blocks never; a shop that moved real
 * money only with the extra tick. It keeps a short record and the staff log
 * line. The shop's files are queued there and removed after, through the
 * Storage API (lib/shop-delete-files.ts).
 *
 * No runtime imports beyond zod, so the dialog can share the words and the
 * confirm rule without pulling server code into the client bundle.
 */

type Admin = ReturnType<typeof createAdminClient>;

/** Why a shop can never be deleted (shop_delete_block): no button at all. */
export const DELETE_BLOCKS = ["demo", "internal", "kept"] as const;
export type DeleteBlock = (typeof DELETE_BLOCKS)[number];

/** Said when a refused delete names its block. */
export const BLOCK_WORDS: Record<DeleteBlock, string> = {
  demo: "The demo store is never deleted",
  internal: "A shop on the internal plan is never deleted",
  kept: "This shop is kept on purpose and is never deleted",
};

const countSchema = z.number().int().nonnegative();

const countsSchema = z.object({
  orders: countSchema,
  products: countSchema,
  customers: countSchema,
  team: countSchema,
  /** Logins that belong to no other shop and are not staff: they go with it. */
  logins_go: countSchema,
  /** Logins another shop or the staff console still uses: they stay. */
  logins_stay: countSchema,
  files: countSchema,
});

const moneySchema = z.object({
  /** Every credit to the wallet, ever. */
  paid_in_iqd: z.number(),
  /** Every charge from the wallet, ever: our fees. */
  fees_iqd: z.number(),
  wallet_iqd: z.number(),
  receipts_approved: countSchema,
  card_payments: countSchema,
});

/* A refusal has none of these keys, so it never parses as an answer; zod drops `success`. */
const previewSchema = z.object({
  shop: z.object({
    id: z.string(),
    number: z.number().int(),
    name: z.string().nullable(),
    slug: z.string().nullable(),
    plan: z.string().nullable(),
    status: z.string().nullable(),
    created_at: z.string().nullable(),
    owner_email: z.string().nullable(),
    owner_phone: z.string().nullable(),
  }),
  block: z.enum(DELETE_BLOCKS).nullable(),
  counts: countsSchema,
  money: moneySchema,
  /** Fermi's money history changes if it goes: the extra tick is needed. */
  money_moved: z.boolean(),
});

export type ShopDeletePreview = z.infer<typeof previewSchema>;
export type ShopDeleteMoney = z.infer<typeof moneySchema>;

const refusedSchema = z.object({
  success: z.literal(false),
  error: z.enum(["not_found", "wrong_number", "blocked", "needs_force"]),
  block: z.enum(DELETE_BLOCKS).optional(),
});

const deletedSchema = z.object({
  /** The shop was deleted already (a second tab, or an answer that got lost): its record answers. */
  repeat: z.boolean(),
  shop_number: z.number().int(),
  shop_name: z.string().nullable(),
  counts: countsSchema.extend({
    logins_removed: countSchema,
    logins_kept: countSchema,
    files: countSchema,
  }),
  forced: z.boolean(),
});

export type ShopDeleted = z.infer<typeof deletedSchema>;

type Refusal = { ok: false; status: 403 | 404 | 409; error: string };

const REFUSALS: Record<z.infer<typeof refusedSchema>["error"], Omit<Refusal, "ok">> = {
  not_found: { status: 404, error: "Merchant not found" },
  wrong_number: { status: 409, error: "The shop number you typed is not this shop's. Nothing was deleted" },
  blocked: { status: 403, error: "This shop is never deleted" },
  needs_force: {
    status: 409,
    error: "This shop moved real money. Tick \"I know. Delete it anyway\" to delete it",
  },
};

function refusalOf(data: z.infer<typeof refusedSchema>): Refusal {
  const refusal = REFUSALS[data.error];
  if (data.error === "blocked" && data.block) return { ok: false, status: refusal.status, error: BLOCK_WORDS[data.block] };
  return { ok: false, ...refusal };
}

/** Why a shop is never deleted, or null when a super admin may delete it. */
export async function readDeleteBlock(supabase: Admin, tenantId: string): Promise<DeleteBlock | null> {
  const { data, error } = await supabase.rpc("shop_delete_block", { _tenant_id: tenantId });
  if (error) throw error;
  return z.enum(DELETE_BLOCKS).nullable().parse(data);
}

/** What goes and what money the shop moved, for the dialog. Super admins only (the database checks). */
export async function readShopDeletePreview(
  supabase: Admin,
  tenantId: string,
  actor: StaffActor,
): Promise<{ ok: true; preview: ShopDeletePreview } | Refusal> {
  const { data, error } = await supabase.rpc("admin_shop_delete_preview", {
    _tenant_id: tenantId,
    _admin_user_id: actor.id,
  });
  if (error) throw error;
  const refused = refusedSchema.safeParse(data);
  if (refused.success) return refusalOf(refused.data);
  return { ok: true, preview: previewSchema.parse(data) };
}

/**
 * Delete the shop. `confirmNumber` is the shop number staff typed; the
 * database checks it against the shop's own. `force` is the extra tick for a
 * shop that moved real money. A second press after a delete gets the first
 * answer back with `repeat`.
 */
export async function deleteShop(
  supabase: Admin,
  tenantId: string,
  confirmNumber: number,
  reason: string,
  force: boolean,
  actor: StaffActor,
): Promise<{ ok: true; deleted: ShopDeleted } | Refusal> {
  const { data, error } = await supabase.rpc("admin_delete_shop", {
    _tenant_id: tenantId,
    _confirm_number: confirmNumber,
    _reason: reason,
    _force: force,
    _admin_user_id: actor.id,
  });
  if (error) throw error;
  const refused = refusedSchema.safeParse(data);
  if (refused.success) return refusalOf(refused.data);
  return { ok: true, deleted: deletedSchema.parse(data) };
}

/** The shop number as staff typed it ("100166" or "#100166"), or null. */
export function typedShopNumber(text: string): number | null {
  const digits = text.trim().replace(/^#/, "");
  if (!/^\d{1,15}$/.test(digits)) return null;
  return Number(digits);
}

/**
 * The red button waits until the number typed is the shop's, the reason has
 * its letters, and a shop that moved money has the extra tick.
 */
export function canConfirmDelete(input: {
  typed: string;
  shopNumber: number;
  reasonOk: boolean;
  moneyMoved: boolean;
  forced: boolean;
}): boolean {
  return (
    typedShopNumber(input.typed) === input.shopNumber &&
    input.reasonOk &&
    (!input.moneyMoved || input.forced)
  );
}
