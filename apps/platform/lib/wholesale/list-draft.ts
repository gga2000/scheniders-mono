import { getsBulk, levelPrice, priceFor, PRICE_STEP, DOZEN } from "@scheniders/shared/wholesale";
import { z } from "zod";
import { goodKey, goodName, goodShort } from "./goods";
import type { Account, Ask, Carrier, Good, GoodsSettings, Move, ShopLevel } from "./schemas";

/**
 * A list being written, and everything the window shows about it. Pure: the
 * window (components/wholesale/windows/list) holds the draft and draws this.
 */

export const DUE_DAYS = [0, 7, 14, 30] as const;

/** What a row still asks after a list was said, photographed or pasted: the words heard, and what is not sure in them. */
const heardMark = z.object({
    said: z.string(),
    /** Another good may be meant; no unit came with the number; a carton of how many; no number at all. */
    why: z.enum(["good", "unit", "carton", "count"]),
    /** The number that came without a unit. */
    count: z.number().nullable(),
});
export type HeardMark = z.infer<typeof heardMark>;

export const listDraftSchema = z.object({
    /** Pieces of each good, by goodKey. */
    qty: z.record(z.string(), z.number()),
    /** Prices the merchant wrote by hand on this list. */
    hand: z.record(z.string(), z.number()),
    /** Goods whose price agreed with this shop was taken back on this list. */
    released: z.record(z.string(), z.boolean()),
    /** Prices the list was saved with: they stay until today's are asked for. */
    kept: z.record(z.string(), z.number()),
    off: z.number(),
    note: z.string(),
    dueDays: z.number(),
    carrier: z.enum(["driver", "garage", "self"]),
    /** Goods on trial: nothing is owed until they are sold. */
    trial: z.boolean().default(false),
    /** Rows a reader filled and is not sure of, by goodKey. Touching the row answers it. */
    heard: z.record(z.string(), heardMark).default({}),
    pay: z.discriminatedUnion("mode", [z.object({ mode: z.enum(["half", "all"]) }), z.object({ mode: z.literal("typed"), amount: z.number() })]),
});
export type ListDraft = z.infer<typeof listDraftSchema>;

export const emptyDraft = (carrier: Carrier): ListDraft => ({ qty: {}, hand: {}, released: {}, kept: {}, off: 0, note: "", dueDays: 0, carrier, trial: false, heard: {}, pay: { mode: "typed", amount: 0 } });

/** A saved list opened again to be changed. */
export function draftOfMove(move: Move, dueDays: number): ListDraft {
    const draft = emptyDraft(move.carrier ?? "driver");
    for (const line of move.lines) {
        const key = goodKey(line);
        draft.qty[key] = (draft.qty[key] ?? 0) + line.qty;
        draft.kept[key] = line.price;
    }
    return { ...draft, off: move.off, note: move.note ?? "", dueDays, trial: move.kind === "trial" };
}

/** A list the shop sent from its link: its goods, at the prices it saw. */
export function draftOfAsk(draft: ListDraft, ask: Pick<Ask, "lines" | "note">): ListDraft {
    const next: ListDraft = { ...draft, qty: {}, heard: {}, kept: {}, note: ask.note ?? "" };
    for (const line of ask.lines) {
        const key = goodKey(line);
        next.qty[key] = (next.qty[key] ?? 0) + line.qty;
        next.kept[key] = line.price;
    }
    return next;
}

/** What the shop took on its last list. */
export function likeLastTime(draft: ListDraft, last: Move): ListDraft {
    const qty: Record<string, number> = {};
    for (const line of last.lines) if (line.product_id) qty[goodKey(line)] = (qty[goodKey(line)] ?? 0) + line.qty;
    return { ...draft, qty, heard: {} };
}

/** The start of another list for the same goods, for a shop with its own prices. */
export const sameGoods = (draft: ListDraft, qty: Record<string, number>): ListDraft => ({ ...draft, qty, heard: {} });

/** Goods a saved list holds that are not among today's goods any more (put away since): they stay on it at their price. */
export function goodsWithHeld(goods: readonly Good[], lines: Move["lines"]): Good[] {
    const known = new Set(goods.map(goodKey));
    const missing = new Map<string, Good>();
    for (const line of lines) {
        const key = goodKey(line);
        if (!line.product_id || known.has(key) || missing.has(key)) continue;
        missing.set(key, { product_id: line.product_id, variant_id: line.variant_id, name: line.name, short_name: null, variant_name: null, image: line.image, online: line.price, cost: null, free: 0, price: line.price, at_rate: null, keep_online: 0, at_shops: 0, sold_60d: null });
    }
    return [...missing.values(), ...goods];
}

export interface Missing {
    name: string;
    pieces: number;
}

/** No more of anything than the shelf has, and what had to be left out. `lines` name the goods that are gone. */
export function fitShelf(draft: ListDraft, on: Pick<ListFor, "goods" | "held">, lines: readonly { product_id: string | null; variant_id: string | null; name: string }[] = []): { draft: ListDraft; missing: Missing[] } {
    const qty: Record<string, number> = {};
    const missing: Missing[] = [];
    for (const [key, asked] of Object.entries(draft.qty)) {
        const good = on.goods.find((g) => goodKey(g) === key);
        const most = good ? Math.max(0, good.free) + (on.held[key] ?? 0) : 0;
        if (Math.min(asked, most) > 0) qty[key] = Math.min(asked, most);
        if (asked > most) missing.push({ name: good ? goodShort(good) : lines.find((l) => goodKey(l) === key)?.name ?? "", pieces: asked - most });
    }
    return { draft: { ...draft, qty }, missing: missing.filter((m) => m.name) };
}

export interface ListFor {
    goods: readonly Good[];
    settings: GoodsSettings;
    level: ShopLevel;
    specials: Account["specials"];
    /** Pieces this same list already holds, when it is being changed: they can be taken again. */
    held: Record<string, number>;
}

/** Why a price written by hand is asked about before it is saved. */
export type PriceDoubt = "cost" | "online" | "low";

export interface ListRow {
    key: string;
    good: Good;
    name: string;
    short: string;
    qty: number;
    price: number;
    /** The price of the shop's level, before the quantity. */
    usual: number;
    /** This price was written for this shop, now or before. */
    own: boolean;
    /** The quantity made it cheaper: the price before that, else null. */
    bulkFrom: number | null;
    /** One dozen more and the piece gets cheaper by this much. */
    nearBulk: number | null;
    /** Pieces that can be put on this list, and what is left after it. */
    most: number;
    left: number;
    /** It takes from what is kept for the online store. */
    eatsOnline: boolean;
    /** Nobody gave it a price yet: it stands at its cost. */
    atCost: boolean;
    /** How much under the cost, for a price that is. */
    underCost: number | null;
    doubt: PriceDoubt | null;
    /** The reader filled it and is not sure. */
    heard: HeardMark | null;
}

/** A price as typed, below which it is asked about: 60% of the usual one. */
const LOW_SHARE = 0.6;

function rowOf(draft: ListDraft, good: Good, on: ListFor): ListRow {
    const key = goodKey(good);
    const qty = draft.qty[key] ?? 0;
    const hand = draft.hand[key];
    const kept = draft.kept[key];
    const agreed = on.specials.find((s) => goodKey(s) === key)?.price ?? null;
    const special = draft.released[key] ? null : agreed;
    const usual = levelPrice(good, on.settings, on.level);
    const price = hand ?? kept ?? priceFor(good, on.settings, on.level, special, qty);
    const automatic = hand === undefined && kept === undefined;
    const bulk = automatic && getsBulk(on.settings, special, qty);
    const most = Math.max(0, good.free) + (on.held[key] ?? 0);
    const from = on.settings.bulk_dozens * DOZEN;
    const near = automatic && !bulk && special === null && on.settings.bulk_off > 0 && qty >= from - DOZEN && qty < from && most >= from
        ? price - priceFor(good, on.settings, on.level, null, from)
        : 0;
    const low = hand !== undefined && price < usual * LOW_SHARE;
    const underCost = good.cost !== null && price < good.cost ? good.cost - price : null;
    return {
        key,
        good,
        name: goodName(good),
        short: goodShort(good),
        qty,
        price,
        usual,
        own: hand !== undefined || (automatic && special !== null),
        bulkFrom: bulk && price < usual ? usual : null,
        nearBulk: near > 0 ? near : null,
        most,
        left: most - qty,
        eatsOnline: qty > 0 && most - qty < good.keep_online,
        atCost: automatic && special === null && good.price === null && good.online <= 0,
        underCost,
        heard: qty > 0 ? draft.heard[key] ?? null : null,
        doubt: hand === undefined || qty === 0 ? null : underCost !== null ? "cost" : good.online > 0 && price > good.online ? "online" : low ? "low" : null,
    };
}

export interface ListView {
    rows: ListRow[];
    /** The rows with something on them. */
    taken: ListRow[];
    pieces: number;
    gross: number;
    off: number;
    total: number;
    /** What it adds to the shop's account: nothing for goods on trial. */
    owed: number;
    /** What is paid with the list. */
    pay: number;
    /** What the merchant earns from it, and how many goods have no cost to count it with. */
    earn: number;
    noCost: number;
    /** Some prices are the ones the list was saved with, not today's. */
    hasOldPrices: boolean;
}

export function viewList(draft: ListDraft, on: ListFor): ListView {
    const rows = on.goods.map((g) => rowOf(draft, g, on));
    const taken = rows.filter((r) => r.qty > 0);
    const gross = taken.reduce((sum, r) => sum + r.qty * r.price, 0);
    const off = draft.trial ? 0 : Math.min(draft.off, gross);
    const total = gross - off;
    // Half or all of what? Nothing is owed on goods on trial, only an amount can be paid beside them.
    const pay = draft.trial && draft.pay.mode !== "typed" ? { mode: "typed" as const, amount: 0 } : draft.pay;
    return {
        rows,
        taken,
        pieces: taken.reduce((sum, r) => sum + r.qty, 0),
        gross,
        off,
        total,
        owed: draft.trial ? 0 : total,
        pay: pay.mode === "typed" ? pay.amount : pay.mode === "all" ? total : Math.round(total / 2 / PRICE_STEP) * PRICE_STEP,
        earn: taken.reduce((sum, r) => (r.good.cost === null ? sum : sum + r.qty * (r.price - r.good.cost)), 0) - off,
        noCost: taken.filter((r) => r.good.cost === null).length,
        hasOldPrices: taken.some((r) => draft.hand[r.key] === undefined && draft.kept[r.key] !== undefined && draft.kept[r.key] !== rowOf({ ...draft, kept: {} }, r.good, on).price),
    };
}

export function setPieces(draft: ListDraft, row: Pick<ListRow, "key" | "most">, qty: number): ListDraft {
    const next = { ...draft.qty };
    const pieces = Math.max(0, Math.min(row.most, qty));
    if (pieces) next[row.key] = pieces;
    else delete next[row.key];
    return { ...answerHeard(draft, row.key), qty: next };
}

/** The merchant looked at a row the reader was not sure of. */
export function answerHeard(draft: ListDraft, key: string): ListDraft {
    if (!draft.heard[key]) return draft;
    const heard = { ...draft.heard };
    delete heard[key];
    return { ...draft, heard };
}

/** A price written by hand. The usual price written back means there is no price of its own any more. */
export function setHand(draft: ListDraft, row: Pick<ListRow, "key" | "usual">, price: number): ListDraft {
    const hand = { ...draft.hand };
    const released = { ...draft.released };
    delete hand[row.key];
    delete released[row.key];
    const kept = draft.kept[row.key];
    if (kept !== undefined ? price !== kept : price !== row.usual) hand[row.key] = price;
    else if (kept === undefined) released[row.key] = true;
    return { ...draft, hand, released };
}

/** The lines as the database takes them. `keep` says whether the price stays with the shop after this list. */
export function linesToSave(draft: ListDraft, view: ListView, on: ListFor) {
    return view.taken.map((r) => {
        const hand = draft.hand[r.key];
        const agreed = on.specials.some((s) => goodKey(s) === r.key);
        const keep = hand !== undefined ? (hand === r.usual ? "clear" : "set") : draft.released[r.key] && agreed ? "clear" : null;
        return { product_id: r.good.product_id, variant_id: r.good.variant_id, qty: r.qty, price: r.price, keep };
    });
}

/** Something worth one question before saving. It never blocks: a yes is remembered by its key. */
export type SaveDoubt =
    | { about: "heard"; key: string; rows: ListRow[] }
    | { about: "price"; key: string; row: ListRow; more: number }
    | { about: "off"; key: string }
    | { about: "pay"; key: string; over: number };

/** A payment this much over the debt is asked about. */
export const PAY_OVER = 250_000;
/** A discount of this share of the list or more. */
const BIG_OFF = 0.4;

export const payOver = (amount: number, balance: number): number => amount - Math.max(0, balance);

export function doubtOf(view: ListView, balanceBefore: number, answered: readonly string[], editing: boolean): SaveDoubt | null {
    const odd = view.taken.filter((r) => r.doubt);
    const heard = view.taken.filter((r) => r.heard);
    const doubts: SaveDoubt[] = [];
    if (heard.length) doubts.push({ about: "heard", key: `heard:${heard.map((r) => `${r.key}=${r.qty}`).join()}`, rows: heard });
    if (odd.length) doubts.push({ about: "price", key: `price:${odd.map((r) => `${r.key}=${r.price}`).join()}`, row: odd[0], more: odd.length - 1 });
    if (view.gross > 0 && view.off >= view.gross * BIG_OFF) doubts.push({ about: "off", key: `off:${view.off}/${view.gross}` });
    const over = editing ? 0 : payOver(view.pay, balanceBefore + view.owed);
    if (over >= PAY_OVER) doubts.push({ about: "pay", key: `pay:${view.pay}/${view.total}`, over });
    return doubts.find((d) => !answered.includes(d.key)) ?? null;
}

/** Back to the usual price, on every row that was asked about. */
export function dropOddPrices(draft: ListDraft, view: ListView): ListDraft {
    const hand = { ...draft.hand };
    for (const row of view.taken) if (row.doubt) delete hand[row.key];
    return { ...draft, hand };
}
