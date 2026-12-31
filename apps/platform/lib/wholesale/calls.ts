import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@scheniders/supabase";
import type { BillToSave } from "./bill-draft";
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
    /** Goods on trial: the shop pays only for what it sells. Said when the list is made. */
    trial?: boolean;
    /** The list the shop sent from its own link that this one answers. */
    ask_id?: string;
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

/** What was counted at the shop: how many it should have, and how many are still there. */
export interface CountedGood {
    item_ref: string;
    had: number;
    left: number;
}

/** A new dollar. `from` is the last one as it stood on the screen, so a change made elsewhere is not written over. */
export interface RateToSave {
    id: string;
    from: number | null;
    rate: number;
    /** The wholesale prices move with it. */
    follow: boolean;
    /** The costs of the products too. */
    costs: boolean;
}

/** A debt in steps: all of what the shop owes, as it stood on the screen. */
export interface PlanToSave {
    id: string;
    shopId: string;
    total: number;
    step: number;
    firstOn: string;
    /** The shop said yes to his face. */
    agreed: boolean;
}

/** So much money by a day, and who will be asked for it. */
export interface GoalToSave {
    id: string;
    amount: number;
    byOn: string;
    shops: { shop_id: string; amount: number }[];
}

export type PlanStepTaken = "agree" | "wait" | "close" | "open";

export type LinkStep = "open" | "new" | "close" | "sent";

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
        /** What a visit counted. What is missing was sold and is billed; with `takeBack` the rest comes back to the shelf. */
        saveCount: (id: string, shopId: string, items: CountedGood[], takeBack: boolean) =>
            answer(client.rpc("wholesale_save_count", { p_tenant_id, p_id: id, p_shop_id: shopId, p_items: items.map((i) => ({ ...i })), p_take_back: takeBack })),
        /** Crosses a move out, or brings it back. A count is crossed out whole, by either of its moves. */
        cross: (moveId: string, out: boolean) => answer(client.rpc("wholesale_void", { p_tenant_id, p_move_id: moveId, p_void: out })),
        savePrices: (rules: PriceRulesToSave | null, items: PriceToSave[]) =>
            answer(client.rpc("wholesale_save_prices", { p_tenant_id, p_settings: rules && { ...rules }, p_items: items.map((i) => ({ ...i })) })),
        saveRate: (dollar: RateToSave) =>
            answer(client.rpc("wholesale_save_rate", { p_tenant_id, p_id: dollar.id, p_rate: dollar.rate, p_from: dollar.from ?? undefined, p_follow: dollar.follow, p_costs: dollar.costs })),
        /** Takes back the newest dollar, with the prices and the costs it moved. */
        undoRate: (id: string) => answer(client.rpc("wholesale_undo_rate", { p_tenant_id, p_id: id })),
        /** Down until this moment, or up again. */
        setShutter: (until: Date | null) => answer(client.rpc("wholesale_set_shutter", { p_tenant_id, p_until: until?.toISOString() })),
        savePlan: (plan: PlanToSave) =>
            answer(client.rpc("wholesale_save_plan", { p_tenant_id, p_id: plan.id, p_shop_id: plan.shopId, p_total: plan.total, p_step: plan.step, p_first_on: plan.firstOn, p_agreed: plan.agreed })),
        /** The shop said yes to his face, or the plan is dropped; each has its way back. The debt never moves. */
        markPlan: (planId: string, what: PlanStepTaken) => answer(client.rpc("wholesale_mark_plan", { p_tenant_id, p_id: planId, p_what: what })),
        /** From now on these goods stand first on the pages of these shops. */
        saveFresh: (id: string, goods: { product_id: string; variant_id: string | null }[], shopIds: string[]) =>
            answer(client.rpc("wholesale_save_fresh", { p_tenant_id, p_id: id, p_goods: goods.map(({ product_id, variant_id }) => ({ product_id, variant_id })), p_shops: shopIds })),
        freshSent: (id: string, shopId: string) => answer(client.rpc("wholesale_mark_fresh", { p_tenant_id, p_id: id, p_what: "sent", p_shop_id: shopId })),
        /** Takes the new goods off the shops' pages, or puts them there again. */
        markFresh: (id: string, what: "back" | "again") => answer(client.rpc("wholesale_mark_fresh", { p_tenant_id, p_id: id, p_what: what })),
        setLink: (shopId: string, what: LinkStep) => answer(client.rpc("wholesale_set_link", { p_tenant_id, p_shop_id: shopId, p_what: what })),
        /** A list from a shop's link: refused, or waiting again. Accepting one is `saveList` with its `ask_id`. */
        answerAsk: (askId: string, what: "decline" | "wait") => answer(client.rpc("wholesale_answer_ask", { p_tenant_id, p_ask_id: askId, p_what: what })),
        saveBill: (bill: BillToSave) => answer(client.rpc("wholesale_save_bill", { p_tenant_id, p_bill: { ...bill } })),
        /** Crosses a bill out with the goods it brought, or brings it back. */
        crossBill: (id: string, out: boolean) => answer(client.rpc("wholesale_void_bill", { p_tenant_id, p_id: id, p_void: out })),
        setBillDue: (id: string, dueOn: string | null) => answer(client.rpc("wholesale_set_bill_due", { p_tenant_id, p_id: id, p_due_on: dueOn ?? undefined })),
        /** `amount` is in the bill's money; `rate` is what a dollar cost him that day. */
        payBill: (pay: { id: string; billId: string; amount: number; rate: number | null }) =>
            answer(client.rpc("wholesale_pay_bill", { p_tenant_id, p_id: pay.id, p_bill_id: pay.billId, p_amount: pay.amount, p_rate: pay.rate ?? undefined })),
        crossBillPay: (id: string, out: boolean) => answer(client.rpc("wholesale_void_bill_pay", { p_tenant_id, p_id: id, p_void: out })),
        /** What is in his hand now, and what the single sales leave there on a usual day. */
        setCash: (now: number, daily: number) => answer(client.rpc("wholesale_set_cash", { p_tenant_id, p_amount: now, p_daily: daily })),
        saveGoal: (goal: GoalToSave) => answer(client.rpc("wholesale_save_goal", { p_tenant_id, p_id: goal.id, p_amount: goal.amount, p_by_on: goal.byOn, p_shops: goal.shops.map((shop) => ({ ...shop })) })),
        goalSent: (id: string, shopId: string) => answer(client.rpc("wholesale_mark_goal", { p_tenant_id, p_id: id, p_what: "sent", p_shop_id: shopId })),
        markGoal: (id: string, what: "close" | "open") => answer(client.rpc("wholesale_mark_goal", { p_tenant_id, p_id: id, p_what: what })),
        setSpecial: (shopId: string, good: { product_id: string; variant_id: string | null }, price: number | null) =>
            answer(client.rpc("wholesale_set_special", { p_tenant_id, p_shop_id: shopId, p_product_id: good.product_id, p_variant_id: good.variant_id ?? undefined, p_price: price ?? undefined })),
    };
}

export type WholesaleCalls = ReturnType<typeof wholesaleCalls>;
