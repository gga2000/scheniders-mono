import { z } from "zod";

/** Why pieces left without being sold, in the order the bar stacks them. */
export const LOSS_KINDS = ["broken", "missing", "taken", "tester", "other"] as const;
export type LossKind = (typeof LOSS_KINDS)[number];
const kindSchema = z.enum(["sold", "found", ...LOSS_KINDS]);

const monthRowsSchema = z.array(
    z.object({
        month: z.string(),
        kind: kindSchema,
        pieces: z.coerce.number(),
        /** Null for members who may not see cost. */
        cost: z.coerce.number().nullable(),
        pieces_without_cost: z.coerce.number().nullable(),
    }),
);

export interface ExitMonth {
    /** The month's first day, yyyy-mm-dd. */
    month: string;
    sold: number;
    losses: Array<{ kind: LossKind; pieces: number; cost: number | null }>;
    lost: number;
    lostCost: number | null;
    /** Pieces the count found over what the app had. */
    found: number;
    /** Lost pieces whose product has no cost, so the money above leaves them out. */
    uncosted: number;
}

/** stock_exit_months as months, the newest first, from the first month anything moved. */
export function exitMonths(data: unknown): ExitMonth[] {
    const by = new Map<string, ExitMonth>();
    for (const row of monthRowsSchema.parse(data)) {
        const m = by.get(row.month) ?? { month: row.month, sold: 0, losses: [], lost: 0, lostCost: null, found: 0, uncosted: 0 };
        by.set(row.month, m);
        if (row.kind === "sold") m.sold = Math.max(0, row.pieces);
        else if (row.kind === "found") m.found = row.pieces;
        else if (row.pieces > 0) {
            m.losses.push({ kind: row.kind, pieces: row.pieces, cost: row.cost });
            m.lost += row.pieces;
            if (row.cost !== null) m.lostCost = (m.lostCost ?? 0) + row.cost;
            m.uncosted += row.pieces_without_cost ?? 0;
        }
    }
    for (const m of by.values()) m.losses.sort((a, b) => LOSS_KINDS.indexOf(a.kind) - LOSS_KINDS.indexOf(b.kind));
    return [...by.values()].sort((a, b) => (a.month < b.month ? 1 : -1));
}

/** The first day of this month in Baghdad, yyyy-mm-dd. */
export const thisMonth = (now: number): string => `${new Date(now + 3 * 3_600_000).toISOString().slice(0, 7)}-01`;

/** «كانون الأول», with the year once it is not this one. */
export function monthLabel(month: string, now: number, language: string): string {
    const sameYear = month.slice(0, 4) === thisMonth(now).slice(0, 4);
    return new Intl.DateTimeFormat(language === "ar" ? "ar-IQ-u-nu-latn" : "en-US", {
        month: "long",
        ...(sameYear ? {} : { year: "numeric" }),
        timeZone: "UTC",
    }).format(new Date(`${month}T00:00:00Z`));
}

/** What a kind looks like in the bar and beside its name. Checked for colour-blind eyes on white and on the dark card. */
export const LOSS_COLORS: Record<LossKind, string> = {
    broken: "#d91f36",
    missing: "#cc7700",
    taken: "#2f7fd6",
    tester: "#1f8f6b",
    other: "#8a5fc7",
};

export const exitLinesSchema = z.array(
    z.object({
        at: z.string(),
        kind: kindSchema,
        product_id: z.string(),
        product_name: z.string(),
        image_url: z.string().nullable(),
        variant_name: z.string().nullable(),
        pieces: z.coerce.number(),
        cost: z.coerce.number().nullable(),
        who: z.string().nullable(),
        note: z.string().nullable(),
        order_ref: z.string().nullable(),
        take_kind: z.string().nullable(),
    }),
);
export type ExitLine = z.infer<typeof exitLinesSchema>[number];
