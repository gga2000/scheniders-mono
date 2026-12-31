import { z } from "zod";
import { sameMoney } from "./bill-money";
import { goodKey, goodName } from "./goods";
import type { HeardBill } from "./heard-bill";
import { landedCosts, type BillCosts, type BillCurrency } from "./landed";
import type { Bill, Good } from "./schemas";

/** A supplier's bill while it is written: what stands on it, what it took to bring it here, and what each piece comes to. */

/** What his eye should look at: which good it is, that the app will make a new one, or its numbers. */
const lineDoubt = z.enum(["good", "new", "numbers"]);
export type LineDoubt = z.infer<typeof lineDoubt>;

const draftLine = z.object({
    /** The row; and the product it will make, when it makes one. */
    id: z.string(),
    /** One of his goods, a product he does not have yet, or something he does not sell (stands, bags): it carries its part and adds no stock. */
    as: z.enum(["good", "new", "other"]),
    good: z.object({ product_id: z.string(), variant_id: z.string().nullable() }).nullable(),
    name: z.string(),
    image: z.string().nullable(),
    qty: z.number(),
    /** One piece, in the bill's money. */
    unit: z.number(),
    /** What the paper calls it, when it was read off one. */
    said: z.string(),
    doubt: lineDoubt.nullable(),
});
export type DraftLine = z.infer<typeof draftLine>;

export const billDraftSchema = z.object({
    supplier: z.string(),
    day: z.string(),
    currency: z.enum(["usd", "iqd"]),
    /** The dollar it is counted at; 0 = not written. */
    rate: z.number(),
    /** What the bill asks for, when it is not what the lines come to; null = the same. */
    total: z.number().nullable(),
    dueOn: z.string().nullable(),
    note: z.string(),
    shipping: z.number(),
    customs: z.number(),
    work: z.number(),
    spread: z.enum(["value", "piece"]),
    lines: z.array(draftLine),
    /** Paid the supplier on the spot, in the bill's money. */
    paid: z.number(),
});
export type BillDraft = z.infer<typeof billDraftSchema>;

/** Customs on nearly everything that comes in, since the start of December 2026. */
export const CUSTOMS = 5;
/** The dirham has stood at this many for a dollar since 1997. */
export const DIRHAMS = 3.6725;

export const newBill = (today: string, rate: number | null): BillDraft => ({
    supplier: "", day: today, currency: "usd", rate: rate ?? 0, total: null, dueOn: null, note: "", shipping: 0, customs: CUSTOMS, work: 0, spread: "value", lines: [], paid: 0,
});

export const LONGEST_NAME = 60;

/** A saved bill, to write it again. */
export const billToDraft = (bill: Bill): BillDraft => {
    const lines = bill.lines.map((line, i): DraftLine => ({
        id: line.product_id && line.made ? line.product_id : `${bill.id}:${i}`, as: line.product_id ? (line.made ? "new" : "good") : "other",
        good: line.product_id ? { product_id: line.product_id, variant_id: line.variant_id } : null,
        name: line.name, image: line.image, qty: line.qty, unit: line.unit, said: "", doubt: null,
    }));
    return {
        supplier: bill.supplier, day: bill.day, currency: bill.currency, rate: bill.rate ?? bill.usd_rate ?? 0, total: sameMoney(sumOf(lines), bill.total) ? null : bill.total, dueOn: bill.due_on, note: bill.note ?? "",
        shipping: bill.shipping, customs: bill.customs, work: bill.work, spread: bill.spread, lines, paid: 0,
    };
};

export const sumOf = (lines: readonly Pick<DraftLine, "qty" | "unit">[]): number => Math.round(lines.reduce((sum, line) => sum + line.qty * line.unit, 0) * 100) / 100;

export const lineOfGood = (id: string, good: Good, rest: Partial<DraftLine> = {}): DraftLine => ({
    id, as: "good", good: { product_id: good.product_id, variant_id: good.variant_id }, name: goodName(good), image: good.image, qty: 0, unit: 0, said: "", doubt: null, ...rest,
});
export const lineOfNew = (id: string, name: string, rest: Partial<DraftLine> = {}): DraftLine => ({ id, as: "new", good: null, name, image: null, qty: 0, unit: 0, said: "", doubt: null, ...rest });

/** What the reader found takes the place of the lines; what he wrote around them stays, unless the paper says it. */
export function fillBill(draft: BillDraft, heard: HeardBill, goods: readonly Good[], today: string, newId: () => string): BillDraft {
    const byKey = new Map(goods.map((good) => [goodKey(good), good]));
    const share = heard.currency === "aed" ? DIRHAMS : 1;
    const lines = heard.lines.map((line): DraftLine => {
        const good = line.key === null ? undefined : byKey.get(line.key);
        const numbers = { qty: line.pieces, unit: Math.round((line.unit / share) * 10_000) / 10_000, said: line.name };
        const doubt = !line.adds || line.unit === 0 ? "numbers" : !good ? "new" : line.sure ? null : "good";
        return good ? lineOfGood(newId(), good, { ...numbers, doubt }) : lineOfNew(newId(), line.name, { ...numbers, doubt });
    });
    const total = heard.total === null ? null : Math.round((heard.total / share) * 100) / 100;
    const currency = heard.currency === "iqd" ? "iqd" : heard.currency === null ? draft.currency : "usd";
    return {
        ...draft, lines, currency, supplier: heard.supplier.slice(0, LONGEST_NAME) || draft.supplier, note: heard.no || draft.note,
        // A bill from the future or from years ago is a date read wrong.
        day: heard.day && heard.day <= today && heard.day >= OLDEST(today) ? heard.day : draft.day,
        customs: currency === "iqd" && draft.currency === "usd" && draft.customs === CUSTOMS ? 0 : draft.customs,
        total: total === null || sameMoney(total, sumOf(lines)) ? null : total,
    };
}
/** A year back. */
const OLDEST = (today: string): string => `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;

/** Another money: goods bought here in dinars paid no customs of his. */
export const inCurrency = (draft: BillDraft, currency: BillCurrency): BillDraft =>
    currency === draft.currency ? draft : { ...draft, currency, customs: currency === "iqd" ? 0 : CUSTOMS, shipping: 0, paid: 0, total: null };

export const setLine = (draft: BillDraft, id: string, change: Partial<DraftLine>): BillDraft => ({ ...draft, lines: draft.lines.map((line) => (line.id === id ? { ...line, ...change } : line)) });
export const dropLine = (draft: BillDraft, id: string): BillDraft => ({ ...draft, lines: draft.lines.filter((line) => line.id !== id) });

export interface BillRow extends DraftLine {
    /** One piece at his door, in dinars; 0 before there is a price. */
    landed: number;
    /** What the product is written at now; null when nothing is. */
    cost: number | null;
    /** Its price in the store, when the piece costs him that much or more. */
    overOnline: number | null;
}

export interface BillView {
    rows: BillRow[];
    /** What the lines come to, and what the bill asks for, in its money. */
    sum: number;
    total: number;
    /** All of it at his door, in dinars. */
    atDoor: number;
    /** How much dearer a piece is than on the bill, in percent. */
    dearer: number;
    pieces: number;
    /** Everything is there to save it. */
    ready: boolean;
}

export function viewBill(draft: BillDraft, goods: readonly Good[]): BillView {
    const byKey = new Map(goods.map((good) => [goodKey(good), good]));
    const sum = sumOf(draft.lines);
    const total = draft.total ?? sum;
    const rate = draft.currency === "usd" ? draft.rate : 1;
    const landed = landedCosts({ ...draft, total, rate }, draft.lines);
    const rows = draft.lines.map((line, i): BillRow => {
        const good = line.good ? byKey.get(goodKey(line.good)) : undefined;
        return { ...line, landed: landed[i], cost: good?.cost ?? null, overOnline: good && good.online > 0 && landed[i] >= good.online ? good.online : null };
    });
    const paper = total * rate;
    const atDoor = Math.round(paper * (1 + draft.customs / 100) + draft.shipping * rate + draft.work);
    return {
        rows, sum, total, atDoor, dearer: paper > 0 ? Math.round((atDoor / paper - 1) * 100) : 0,
        pieces: rows.reduce((all, row) => all + (row.as === "other" ? 0 : row.qty), 0),
        ready: rows.length > 0 && rows.every((row) => row.qty > 0 && row.unit > 0 && row.name.trim() !== "") && total > 0 && rate > 0 && draft.supplier.trim() !== "",
    };
}

/** Asked once before saving, one thing at a time. */
export type BillAsk = { about: "read"; rows: BillRow[] } | { about: "total"; sum: number; total: number } | { about: "over"; row: BillRow; more: number };

export function askBefore(view: BillView, sure: readonly BillAsk["about"][]): BillAsk | null {
    const unseen = view.rows.filter((row) => row.doubt !== null);
    if (unseen.length && !sure.includes("read")) return { about: "read", rows: unseen };
    if (!sure.includes("total") && Math.abs(view.total - view.sum) > view.sum * FAR) return { about: "total", sum: view.sum, total: view.total };
    const [over, ...more] = view.rows.filter((row) => row.overOnline !== null);
    return over && !sure.includes("over") ? { about: "over", row: over, more: more.length } : null;
}
/** A discount or the freight on the bill is small; a total this far off was typed or read wrong. */
const FAR = 0.15;

export interface BillToSave {
    id: string;
    supplier: string;
    day: string;
    currency: BillCurrency;
    rate: number | null;
    total: number;
    due_on: string | null;
    note: string;
    shipping: number;
    customs: number;
    work: number;
    spread: BillCosts["spread"];
    lines: { product_id: string | null; variant_id: string | null; name: string; qty: number; unit: number; made: boolean }[];
    paid: { id: string; amount: number } | null;
    /** The bill this one is written in the place of, as it stood on the screen. */
    replaces?: string;
    rev?: number;
}

export function billToSave(draft: BillDraft, view: BillView, ids: { bill: string; pay: string }, edits?: Pick<Bill, "id" | "rev">): BillToSave {
    return {
        id: ids.bill, supplier: draft.supplier.trim(), day: draft.day, currency: draft.currency, rate: draft.currency === "usd" ? draft.rate : null, total: view.total,
        due_on: draft.dueOn, note: draft.note.trim(), shipping: draft.shipping, customs: draft.customs, work: draft.work, spread: draft.spread,
        lines: draft.lines.map((line) => ({ product_id: line.as === "other" ? null : line.good?.product_id ?? line.id, variant_id: line.as === "good" ? line.good?.variant_id ?? null : null, name: line.name.trim(), qty: line.qty, unit: line.unit, made: line.as === "new" })),
        paid: draft.paid > 0 ? { id: ids.pay, amount: Math.min(draft.paid, view.total) } : null, replaces: edits?.id, rev: edits?.rev,
    };
}
