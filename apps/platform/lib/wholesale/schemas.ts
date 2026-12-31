import { z } from "zod";

/**
 * What the wholesale functions of the database answer
 * (packages/supabase/migrations/*_wholesale_round_*.sql).
 * Days are Baghdad days, "2026-12-30". Money is whole dinars. A balance over
 * zero is what the shop owes; under zero the merchant owes the shop.
 */

const level = z.enum(["small", "big"]);
const stage = z.enum(["pack", "road", "done"]);
const carrier = z.enum(["driver", "garage", "self"]);
const method = z.enum(["cash", "zain", "transfer"]);

/** A debt that comes down a step every week. It stands once the shop said yes; from then on only its steps can be late. */
const plan = z.object({
    id: z.string(),
    total: z.number(),
    step: z.number(),
    first_on: z.string(),
    agreed_on: z.string().nullable(),
    agreed_by: z.enum(["me", "shop"]).nullable(),
    /** What is left of it, never more than the shop owes. */
    still: z.number(),
    /** Of the steps whose day has passed. */
    late: z.number(),
    next_on: z.string().nullable(),
    next_amount: z.number().nullable(),
    paid_on: z.string().nullable(),
});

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
    /** Goods that stand in it on trial, what they are worth, and since when nobody counted them. */
    trial_pieces: z.number(),
    trial_value: z.number(),
    trial_since: z.string().nullable(),
    /** Lists it sent from its own link that nobody answered yet. */
    asks: z.number(),
    /** The day it said its account is not right. */
    differs_on: z.string().nullable(),
    /** Its own link is open. */
    link: z.boolean(),
    link_sent_on: z.string().nullable(),
    /** Its debt in steps, until it is paid. */
    plan: plan.nullable(),
});

export const homeSchema = z.object({
    today: z.string(),
    shops: z.array(homeShop),
    /** Everything owed, every ten days up to today. */
    owed: z.array(z.object({ day: z.string(), owed: z.number() })),
    /** Put away by the merchant, the last one first. */
    away: z.array(z.object({ id: z.string(), name: z.string() })),
    /** The shutter is down over the goods of every shop's page, since when, and until when they were told. */
    shut: z.object({ at: z.string(), until: z.string() }).nullable(),
});

const goodsLine = z.object({
    product_id: z.string().nullable(),
    variant_id: z.string().nullable(),
    name: z.string(),
    qty: z.number(),
    price: z.number(),
});
const pictureLine = goodsLine.extend({ image: z.string().nullable() });
const paperShop = z.object({ id: z.string(), name: z.string(), city: z.string().nullable(), contact: z.string().nullable(), phone: z.string().nullable() });

/** A list a shop sent from its own link, waiting for an answer. */
const ask = z.object({ id: z.string(), at: z.string(), day: z.string(), note: z.string().nullable(), shop: paperShop, lines: z.array(pictureLine) });

const otherShop = z.object({ shop_id: z.string(), name: z.string() }).nullable();

const move = z.object({
    id: z.string(),
    /** Goods on trial go out as "trial"; a count writes what was "sold", and "tback" for what came back to the shelf. */
    kind: z.enum(["open", "list", "pay", "back", "trial", "sold", "tback"]),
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
    /** The count that wrote it: what was sold and what came back stand and fall together. */
    count_id: z.string().nullable(),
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
    /** Its goods on trial were counted since. */
    counted: z.boolean(),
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
        /** Who said the number is right: the merchant here, or the shop from its link. */
        settled_by: z.enum(["me", "shop"]).nullable(),
        differs_on: z.string().nullable(),
        moves_after_settled: z.number().nullable(),
        promise_on: z.string().nullable(),
        promise_amount: z.number().nullable(),
        reminded_on: z.string().nullable(),
        greeted_on: z.string().nullable(),
        archived: z.boolean(),
        /** The key to its own page; null for who may only look. */
        link_code: z.string().nullable(),
        link: z.enum(["none", "open", "closed"]),
        link_sent_on: z.string().nullable(),
        link_seen_at: z.string().nullable(),
    }),
    /** Goods that stand in it on trial, one price each. `item_ref` names a good even after its product was deleted. */
    trial: z.array(z.object({
        item_ref: z.string(),
        product_id: z.string().nullable(),
        variant_id: z.string().nullable(),
        name: z.string(),
        image: z.string().nullable(),
        price: z.number(),
        pieces: z.number(),
    })),
    /** The day of the last count, or of the first goods when nobody counted yet. */
    trial_since: z.object({ day: z.string(), counted: z.boolean() }).nullable(),
    asks: z.array(ask),
    /** Its debt in steps; a paid one stays for a week. */
    plan: plan.nullable(),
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

export const listsSchema = z.object({
    today: z.string(),
    /** How many arrived in all; `lists` carries the last 60 of them. */
    done_in_all: z.number(),
    asks: z.array(ask),
    lists: z.array(z.object({
        id: z.string(),
        kind: z.enum(["list", "trial"]),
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
    kind: z.enum(["list", "trial", "sold", "pay"]),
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
    counted: z.boolean(),
    shop: paperShop,
    lines: z.array(goodsLine),
});

export const goodsSchema = z.object({
    settings: z.object({
        price_percent: z.number(),
        big_off: z.number(),
        bulk_dozens: z.number(),
        bulk_off: z.number(),
        /** The last dollar written, and when. */
        usd_rate: z.number().nullable(),
        usd_at: z.string().nullable(),
        /** The dollar the prices stand at: the same one, unless they were told not to follow. */
        price_rate: z.number().nullable(),
        percent_rate: z.number().nullable(),
        usd_follow: z.boolean(),
        usd_costs: z.boolean(),
    }),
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
        /** Written by hand, and the dollar of that day. */
        price: z.number().nullable(),
        at_rate: z.number().nullable(),
        keep_online: z.number(),
        /** Pieces that stand in the shops on trial. */
        at_shops: z.number(),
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

/** Every open debt with the dollar of its day. */
export const meltSchema = z.object({
    today: z.string(),
    /** The last dollar written. */
    rate: z.number().nullable(),
    /** The day of the first one. */
    rates_since: z.string().nullable(),
    /** What a piece costs today, on average over what the shops took. */
    piece_cost: z.number().nullable(),
    debts: z.array(z.object({ shop_id: z.string(), shop: z.string(), day: z.string(), owed: z.number(), rate: z.number().nullable() })),
});

const goodRef = z.object({ product_id: z.string(), variant_id: z.string().nullable() });
/** Before new goods are told: who buys that kind, and the last ones that were told. */
export const freshSchema = z.object({
    shops: z.array(z.object({
        id: z.string(),
        /** Pieces of that kind it took in half a year. */
        pieces: z.number(),
        /** Whether it has a page of its own. One he closed is not opened again by itself. */
        link: z.enum(["none", "open", "closed"]),
        link_code: z.string().nullable(),
        specials: z.array(goodRef.extend({ price: z.number() })),
    })),
    last: z.object({ id: z.string(), day: z.string(), goods: z.array(goodRef), shops: z.array(z.object({ id: z.string(), sent_on: z.string().nullable() })) }).nullable(),
});

const currency = z.enum(["usd", "iqd"]);

/** One bill of a supplier, or only a debt when no pieces came with it. `total` and `paid` are in the bill's own money. */
const owedBill = z.object({
    id: z.string(),
    supplier: z.string(),
    day: z.string(),
    currency,
    /** The dollar it was counted at; null for a bill in dinars. */
    rate: z.number().nullable(),
    total: z.number(),
    paid: z.number(),
    due_on: z.string().nullable(),
    /** The day it was all paid. */
    paid_on: z.string().nullable(),
    pieces: z.number(),
});

/** What the shops owe him, what he owes, what is in his hand, and the money he is collecting now. */
export const sidesSchema = z.object({
    today: z.string(),
    /** The last dollar written. */
    rate: z.number().nullable(),
    /** Null until he writes what he has. `now` follows every payment since. */
    cash: z.object({ day: z.string(), daily: z.number(), now: z.number() }).nullable(),
    /** Every open debt of the shops, the oldest first. */
    debts: z.array(z.object({ shop_id: z.string(), owed: z.number(), day: z.string(), due_on: z.string() })),
    /** How a shop pays, from its last eight days with a payment. */
    habits: z.array(z.object({
        shop_id: z.string(),
        pays: z.number(),
        usual: z.number(),
        most: z.number(),
        /** Days between two payments; null until it paid three times. */
        gap: z.number().nullable(),
    })),
    suppliers: z.array(z.string()),
    /** Still owed, the nearest first; then the last twenty that were paid. */
    bills: z.array(owedBill),
    goal: z.object({
        id: z.string(),
        day: z.string(),
        amount: z.number(),
        by_on: z.string(),
        /** Everything the shops paid since, the ones he did not ask too. */
        got: z.number(),
        shops: z.array(z.object({
            shop_id: z.string(),
            amount: z.number(),
            sent_on: z.string().nullable(),
            /** Of its own page, when it is open. */
            link_code: z.string().nullable(),
            got: z.number(),
        })),
    }).nullable(),
});

export const billSchema = z.object({
    today: z.string(),
    /** Today's dollar, for paying it. */
    usd_rate: z.number().nullable(),
    id: z.string(),
    supplier: z.string(),
    day: z.string(),
    currency,
    rate: z.number().nullable(),
    total: z.number(),
    due_on: z.string().nullable(),
    note: z.string().nullable(),
    shipping: z.number(),
    customs: z.number(),
    work: z.number(),
    spread: z.enum(["value", "piece"]),
    voided: z.boolean(),
    /** Another bill was written in its place. */
    replaced: z.boolean(),
    rev: z.number(),
    lines: z.array(pictureLine.omit({ price: true }).extend({
        /** One piece, in the bill's money; and what it cost at his door, in dinars. */
        unit: z.number(),
        landed: z.number(),
        /** The bill made the product. */
        made: z.boolean(),
        /** What the product is written at now: with what was on the shelf before it. */
        cost: z.number().nullable(),
        /** It has no price yet, so nobody can buy it. */
        unpriced: z.boolean(),
    })),
    pays: z.array(z.object({ id: z.string(), day: z.string(), amount: z.number(), dinars: z.number() })),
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
        /** What a count wrote: the pieces sold, and the ones that came back. */
        sold: z.string().nullish(),
        back: z.string().nullish(),
        /** The key of a shop's link; null when it is closed. */
        code: z.string().nullish(),
        /** How many costs a new dollar moved. */
        costs: z.number().optional(),
        list_no: z.number().optional(),
        rev: z.number().optional(),
        amount: z.number().optional(),
    }),
    z.object({
        ok: z.literal(false),
        reason: z.enum(["short", "changed", "left", "returned", "gone", "moved", "not_clean", "counted", "newer", "answered", "nothing"]),
        items: z.array(z.object({ product_id: z.string(), variant_id: z.string().nullable(), free: z.number(), missing: z.number() })).optional(),
    }),
]);

export type Home = z.infer<typeof homeSchema>;
export type HomeShop = Home["shops"][number];
export type ShopPlan = z.infer<typeof plan>;
export type Account = z.infer<typeof accountSchema>;
export type AccountShop = Account["shop"];
export type Move = Account["moves"][number];
export type Lists = z.infer<typeof listsSchema>;
export type OnTheMove = Lists["lists"][number];
export type Ask = Lists["asks"][number];
export type TrialGood = Account["trial"][number];
export type Paper = z.infer<typeof paperSchema>;
export type Goods = z.infer<typeof goodsSchema>;
export type Good = Goods["items"][number];
export type GoodsSettings = Goods["settings"];
export type Money = z.infer<typeof moneySchema>;
export type Report = z.infer<typeof reportSchema>;
export type Melt = z.infer<typeof meltSchema>;
export type Fresh = z.infer<typeof freshSchema>;
export type Sides = z.infer<typeof sidesSchema>;
export type OwedBill = z.infer<typeof owedBill>;
export type Goal = NonNullable<Sides["goal"]>;
export type Bill = z.infer<typeof billSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type Refusal = Extract<Answer, { ok: false }>;
export type Done = Extract<Answer, { ok: true }>;
export type Stage = z.infer<typeof stage>;
export type Carrier = z.infer<typeof carrier>;
export type PayMethod = z.infer<typeof method>;
export type ShopLevel = z.infer<typeof level>;
