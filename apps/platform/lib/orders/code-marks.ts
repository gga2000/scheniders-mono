// =============================================
// CODE MARKS
//
// Which code, link or creator an order came with (order_code_marks). Kept
// beside the orders, not on them: a mark is never written back with the row.
// The predicate and the tally live together so a dropdown count is exactly
// the length of the list it opens.
// =============================================

import { z } from "zod";
import type { Order } from "@/types/order";

export const codeMarkSchema = z.object({
    order_id: z.string(),
    code_id: z.string(),
    code: z.string(),
    label: z.string().nullable(),
    kind: z.enum(["code", "link"]),
    batch_id: z.string().nullable(),
    /** The creator and the commission: null for staff who may not see money. */
    partner_id: z.string().nullable(),
    partner_name: z.string().nullable(),
    outcome: z.enum(["delivered", "open", "returned", "cancelled"]),
    own_order: z.boolean(),
    commission: z.number().nullable(),
});
export type CodeMark = z.infer<typeof codeMarkSchema>;
export type CodeMarks = ReadonlyMap<string, CodeMark>;

const byOrder = new WeakMap<readonly CodeMark[], CodeMarks>();
/** The marks by order id. One map per answer, shared by the page and every card. */
export function codeMarksById(marks: readonly CodeMark[]): CodeMarks {
    const known = byOrder.get(marks);
    if (known) return known;
    const made = new Map(marks.map((m) => [m.order_id, m]));
    byOrder.set(marks, made);
    return made;
}

/** Filter value for every order that came with any code or link. */
export const ANY_CODE = "any";

/** What the merchant calls it: a link's code is random, so its name wins. */
export const markName = (mark: Pick<CodeMark, "kind" | "code" | "label">): string => (mark.kind === "link" && mark.label ? mark.label : mark.code);

/** One-use codes made together are one choice, not five hundred. */
const codeKey = (mark: CodeMark): string => (mark.batch_id ? `batch:${mark.batch_id}` : `code:${mark.code_id}`);

const partnerKey = (mark: CodeMark): string | null => (mark.partner_id ? `partner:${mark.partner_id}` : null);

function matches(mark: CodeMark | undefined, pick: string): boolean {
    if (!mark) return false;
    return pick === ANY_CODE || pick === codeKey(mark) || pick === partnerKey(mark);
}

/** The rows that came with the picked code, link or creator; no pick keeps them all. */
export function narrowToCode<T extends readonly Order[]>(rows: T, pick: string | undefined, marks: CodeMarks | null): T | Order[] {
    if (!pick) return rows;
    return rows.filter((order) => matches(marks?.get(order.id), pick));
}

export interface CodeChoice {
    /** The filter value. */
    key: string;
    name: string;
    orders: number;
}

export interface CodeSummary {
    partners: CodeChoice[];
    codes: CodeChoice[];
    /** Orders with any code. */
    withCode: number;
    /** Every order the summary was taken over. */
    total: number;
}

export function summarizeCodes(rows: readonly Order[], marks: CodeMarks | null): CodeSummary {
    const partners = new Map<string, CodeChoice>();
    const codes = new Map<string, CodeChoice>();
    let withCode = 0;
    const add = (to: Map<string, CodeChoice>, key: string, name: string) => {
        const choice = to.get(key);
        if (choice) choice.orders += 1;
        else to.set(key, { key, name, orders: 1 });
    };
    for (const order of rows) {
        const mark = marks?.get(order.id);
        if (!mark) continue;
        withCode += 1;
        if (mark.partner_id && mark.partner_name) add(partners, `partner:${mark.partner_id}`, mark.partner_name);
        add(codes, codeKey(mark), mark.batch_id && mark.label ? mark.label : markName(mark));
    }
    const sorted = (from: Map<string, CodeChoice>) => [...from.values()].sort((a, b) => b.orders - a.orders || a.name.localeCompare(b.name));
    return { partners: sorted(partners), codes: sorted(codes), withCode, total: rows.length };
}

/** The picked choice's name in every order of the shop, so a pick stays named when the view has none of its orders. */
export function pickedCodeName(pick: string, marks: CodeMarks | null): string | null {
    for (const mark of marks?.values() ?? []) {
        if (pick === partnerKey(mark)) return mark.partner_name;
        if (pick === codeKey(mark)) return mark.batch_id && mark.label ? mark.label : markName(mark);
    }
    return null;
}
