import { z } from "zod";

/**
 * What the wholesale functions of the database answer
 * (packages/supabase/migrations/20261230232033_wholesale_round_one.sql).
 * Days are Baghdad days, "2026-12-30". Money is whole dinars. A balance over
 * zero is what the shop owes; under zero the merchant owes the shop.
 */

const level = z.enum(["small", "big"]);
const stage = z.enum(["pack", "road", "done"]);
const carrier = z.enum(["driver", "garage", "self"]);
const method = z.enum(["cash", "zain", "transfer"]);

const homeShop = z.object({
    id: z.string(),
    name: z.string(),
    contact: z.string().nullable(),
    /** The governorate's code, as on an order ("BGD"). */
    city: z.string().nullable(),
    area: z.string().nullable(),
    phone: z.string().nullable(),
    level,
    debt_limit: z.number(),
    balance: z.number(),
    /** Money past its day, and since when. */
    late: z.number(),
    late_since: z.string().nullable(),
    /** The day of the oldest debt still open. */
    oldest: z.string().nullable(),
    last_pay: z.string().nullable(),
    last_list: z.string().nullable(),
    /** How many days it usually lets pass between two lists; null until it has three. */
    usual_days: z.number().nullable(),
    promise_on: z.string().nullable(),
    promise_amount: z.number().nullable(),
    reminded_on: z.string().nullable(),
    greeted_on: z.string().nullable(),
    /** Its balance after each of the last seven moves, oldest first. */
    points: z.array(z.number()),
});

export const homeSchema = z.object({
    today: z.string(),
    shops: z.array(homeShop),
    /** Everything owed, every ten days up to today. */
    owed: z.array(z.object({ day: z.string(), owed: z.number() })),
    /** Put away by the merchant, the last one first. */
    away: z.array(z.object({ id: z.string(), name: z.string() })),
});

const goodsLine = z.object({
    product_id: z.string().nullable(),
    variant_id: z.string().nullable(),
    name: z.string(),
    qty: z.number(),
    price: z.number(),
});
const pictureLine = goodsLine.extend({ image: z.string().nullable() });
const otherShop = z.object({ shop_id: z.string(), name: z.string() }).nullable();

const move = z.object({
    id: z.string(),
    kind: z.enum(["open", "list", "pay", "back"]),
    day: z.string(),
    at: z.string(),
    amount: z.number(),
    off: z.number(),
    note: z.string().nullable(),
    list_no: z.number().nullable(),
    due_on: z.string().nullable(),
    stage: stage.nullable(),
    cartons: z.number().nullable(),
    carrier: carrier.nullable(),
    method: method.nullable(),
    /** The list this payment was made with. */
    paid_with: z.string().nullable(),
    /** What was first written, on a payment corrected later. */
    was_amount: z.number().nullable(),
    moved_to: otherShop,
    moved_from: otherShop,
    voided: z.boolean(),
    rev: z.number(),
    /** The account after this move; null on a crossed-out one. */
    balance: z.number().nullable(),
    /** What is still open of it, for a list or an old debt. */
    owed: z.number(),
    late: z.boolean(),
    /** Goods came back from this list. */
    returned: z.boolean(),
    lines: z.array(pictureLine.extend({ source_id: z.string().nullable() })),
});

export const accountSchema = z.object({
    today: z.string(),
    shop: z.object({
        id: z.string(),
        name: z.string(),
        contact: z.string().nullable(),
        city: z.string().nullable(),
        area: z.string().nullable(),
        phone: z.string().nullable(),
        level,
        debt_limit: z.number(),
        settled_on: z.string().nullable(),
        settled_balance: z.number().nullable(),
        moves_after_settled: z.number().nullable(),
        promise_on: z.string().nullable(),
        promise_amount: z.number().nullable(),
        reminded_on: z.string().nullable(),
        greeted_on: z.string().nullable(),
        archived: z.boolean(),
    }),
    /** Oldest first. */
    moves: z.array(move),
    moves_in_all: z.number(),
    /** What the shop holds and can bring back, the newest list first. */
    lots: z.array(z.object({
        source_id: z.string(),
        list_no: z.number().nullable(),
        day: z.string(),
        product_id: z.string(),
        variant_id: z.string().nullable(),
        name: z.string(),
        image: z.string().nullable(),
        price: z.number(),
        pieces: z.number(),
    })),
    discounts: z.array(z.object({ source_id: z.string(), off: z.number(), total: z.number(), back_value: z.number(), back_off: z.number() })),
    /** Prices agreed with this shop. */
    specials: z.array(z.object({ product_id: z.string(), variant_id: z.string().nullable(), price: z.number() })),
});

const paperShop = z.object({ id: z.string(), name: z.string(), city: z.string().nullable(), contact: z.string().nullable(), phone: z.string().nullable() });

export const listsSchema = z.object({
    today: z.string(),
    /** How many arrived in all; `lists` carries the last 60 of them. */
    done_in_all: z.number(),
    lists: z.array(z.object({
        id: z.string(),
        list_no: z.number(),
        day: z.string(),
        amount: z.number(),
        stage,
        cartons: z.number().nullable(),
        carrier: carrier.nullable(),
        rev: z.number(),
        shop: paperShop,
        lines: z.array(pictureLine),
    })),
});

export const paperSchema = z.object({
    id: z.string(),
    kind: z.enum(["list", "pay"]),
    day: z.string(),
    at: z.string(),
    amount: z.number(),
    off: z.number(),
    note: z.string().nullable(),
    voided: z.boolean(),
    rev: z.number(),
    list_no: z.number().nullable(),
    due_on: z.string().nullable(),
    stage: stage.nullable(),
    cartons: z.number().nullable(),
    carrier: carrier.nullable(),
    method: method.nullable(),
    /** The account before it, what was paid with it, and the account after both. */
    before: z.number(),
    paid: z.number(),
    after: z.number(),
    /** The debts a payment closed; null on a list. */
    closed: z.array(z.object({ kind: z.string(), list_no: z.number().nullable(), paid: z.number(), left: z.number() })).nullable(),
    returned: z.boolean(),
    shop: paperShop,
    lines: z.array(goodsLine),
});

export const goodsSchema = z.object({
    settings: z.object({ price_percent: z.number(), big_off: z.number(), bulk_dozens: z.number(), bulk_off: z.number() }),
    items: z.array(z.object({
        product_id: z.string(),
        variant_id: z.string().nullable(),
        name: z.string(),
        short_name: z.string().nullable(),
        variant_name: z.string().nullable(),
        image: z.string().nullable(),
        online: z.number(),
        cost: z.number().nullable(),
        /** On the shelf and not promised to an order. */
        free: z.number(),
        price: z.number().nullable(),
        keep_online: z.number(),
        /** Sold one by one in the last 60 days; null when not asked for. */
        sold_60d: z.number().nullable(),
    })),
});

export const moneySchema = z.object({
    today: z.string(),
    now: z.string(),
    /** Today's sales by the Baghdad hour they came in, 0 to 23. */
    hours: z.array(z.object({ hour: z.number(), online: z.number(), till: z.number() })),
    pays: z.array(z.object({ id: z.string(), shop_id: z.string(), shop: z.string(), amount: z.number(), method, at: z.string() })),
    /** Every open debt, the oldest first. */
    debts: z.array(z.object({ shop_id: z.string(), shop: z.string(), day: z.string(), owed: z.number() })),
});

export const reportSchema = z.object({
    lists: z.number(),
    sold: z.number(),
    returned: z.number(),
    paid: z.number(),
    cost: z.number(),
    pieces: z.number(),
    pieces_without_cost: z.number(),
    owed_now: z.number(),
});

/** What every button that writes gets back: done, or why not. */
export const answerSchema = z.discriminatedUnion("ok", [
    z.object({
        ok: z.literal(true),
        id: z.string().optional(),
        list_no: z.number().optional(),
        rev: z.number().optional(),
        amount: z.number().optional(),
    }),
    z.object({
        ok: z.literal(false),
        reason: z.enum(["short", "changed", "left", "returned", "gone", "moved", "not_clean"]),
        items: z.array(z.object({ product_id: z.string(), variant_id: z.string().nullable(), free: z.number(), missing: z.number() })).optional(),
    }),
]);

export type Home = z.infer<typeof homeSchema>;
export type HomeShop = Home["shops"][number];
export type Account = z.infer<typeof accountSchema>;
export type AccountShop = Account["shop"];
export type Move = Account["moves"][number];
export type Lists = z.infer<typeof listsSchema>;
export type OnTheMove = Lists["lists"][number];
export type Paper = z.infer<typeof paperSchema>;
export type Goods = z.infer<typeof goodsSchema>;
export type Good = Goods["items"][number];
export type GoodsSettings = Goods["settings"];
export type Money = z.infer<typeof moneySchema>;
export type Report = z.infer<typeof reportSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type Refusal = Extract<Answer, { ok: false }>;
export type Done = Extract<Answer, { ok: true }>;
export type Stage = z.infer<typeof stage>;
export type Carrier = z.infer<typeof carrier>;
export type PayMethod = z.infer<typeof method>;
export type ShopLevel = z.infer<typeof level>;
