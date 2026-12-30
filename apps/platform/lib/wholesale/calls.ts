import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@scheniders/supabase";
import type { linesToSave } from "./list-draft";
import { answerSchema, type Answer, type Carrier, type PayMethod, type ShopLevel, type Stage } from "./schemas";

/** The wholesale buttons that write, one line each. The rules are in the database; a refusal comes back as an answer, not an error. */

export interface ShopToSave {
    id: string;
    name: string;
    contact: string;
    city: string;
    area: string;
    phone: string;
    level: ShopLevel;
    debt_limit: number;
    /** What it owed before Fermi: 0 = nothing, left out = as it is. */
    open_amount?: number;
    open_days?: number;
}

export interface ListToSave {
    id: string;
    /** The version being changed; left out for a new list. */
    rev?: number;
    shop_id: string;
    lines: ReturnType<typeof linesToSave>;
    off: number;
    note: string;
    due_days: number;
    carrier: Carrier;
    pay: { id: string; amount: number; method: PayMethod } | null;
}

export interface PriceToSave {
    product_id: string;
    variant_id: string | null;
    /** null = it follows the percent. */
    price: number | null;
    keep_online: number;
}

export interface PriceRulesToSave {
    price_percent: number;
    big_off: number;
    bulk_dozens: number;
    bulk_off: number;
}

export type ShopMark = "no_promise" | "reminded" | "greeted" | "settled" | "small" | "big" | "archive" | "bring_back";

export function wholesaleCalls(client: SupabaseClient<Database>, tenantId: string) {
    const p_tenant_id = tenantId;
    const answer = async (asked: PromiseLike<{ data: unknown; error: Error | null }>): Promise<Answer> => {
        const { data, error } = await asked;
        if (error) throw error;
        return answerSchema.parse(data);
    };
    return {
        saveShop: (shop: ShopToSave) => answer(client.rpc("wholesale_save_shop", { p_tenant_id, p_shop: { ...shop } })),
        markShop: (shopId: string, what: ShopMark) => answer(client.rpc("wholesale_mark_shop", { p_tenant_id, p_shop_id: shopId, p_what: what })),
        promise: (shopId: string, day: string, amount: number) =>
            answer(client.rpc("wholesale_mark_shop", { p_tenant_id, p_shop_id: shopId, p_what: "promise", p_day: day, p_amount: amount })),
        saveList: (list: ListToSave) => answer(client.rpc("wholesale_save_list", { p_tenant_id, p_list: { ...list } })),
        setStage: (moveId: string, change: { stage?: Stage; cartons?: number; carrier?: Carrier }) =>
            answer(client.rpc("wholesale_set_stage", { p_tenant_id, p_move_id: moveId, p_stage: change.stage, p_cartons: change.cartons, p_carrier: change.carrier })),
        savePayment: (pay: { id: string; shopId: string; amount: number; method: PayMethod }) =>
            answer(client.rpc("wholesale_save_payment", { p_tenant_id, p_id: pay.id, p_shop_id: pay.shopId, p_amount: pay.amount, p_method: pay.method })),
        correctPayment: (move: { id: string; rev: number }, amount: number) =>
            answer(client.rpc("wholesale_correct_payment", { p_tenant_id, p_move_id: move.id, p_rev: move.rev, p_amount: amount })),
        movePayment: (move: { id: string; rev: number }, newId: string, toShopId: string) =>
            answer(client.rpc("wholesale_move_payment", { p_tenant_id, p_move_id: move.id, p_rev: move.rev, p_new_id: newId, p_to_shop_id: toShopId })),
        unmovePayment: (newId: string) => answer(client.rpc("wholesale_unmove_payment", { p_tenant_id, p_new_id: newId })),
        saveReturn: (id: string, shopId: string, lines: { product_id: string; variant_id: string | null; qty: number }[]) =>
            answer(client.rpc("wholesale_save_return", { p_tenant_id, p_id: id, p_shop_id: shopId, p_lines: lines })),
        /** Crosses a move out, or brings it back. */
        cross: (moveId: string, out: boolean) => answer(client.rpc("wholesale_void", { p_tenant_id, p_move_id: moveId, p_void: out })),
        savePrices: (rules: PriceRulesToSave | null, items: PriceToSave[]) =>
            answer(client.rpc("wholesale_save_prices", { p_tenant_id, p_settings: rules && { ...rules }, p_items: items.map((i) => ({ ...i })) })),
        setSpecial: (shopId: string, good: { product_id: string; variant_id: string | null }, price: number | null) =>
            answer(client.rpc("wholesale_set_special", { p_tenant_id, p_shop_id: shopId, p_product_id: good.product_id, p_variant_id: good.variant_id ?? undefined, p_price: price ?? undefined })),
    };
}

export type WholesaleCalls = ReturnType<typeof wholesaleCalls>;
