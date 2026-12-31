import { z } from "zod";

/**
 * A supplier's bill photographed, as the window gets it back from
 * /api/wholesale/read-bill. Nothing here saves a bill: the lines fill the
 * draft, and the ones that need his eye say so until he looked at them.
 */

/** Each store's daily allowance. Every read is a paid Gemini call. */
export const BILL_READS_A_DAY = 30;
/** Of a PDF the supplier sent. A photo leaves the phone much smaller. */
export const BILL_MAX_FILE_BYTES = 4 * 1024 * 1024;

const heardBillLine = z.object({
    /** The good it was matched to, by goodKey; null when none of his goods fits. */
    key: z.string().nullable(),
    /** The name as the supplier wrote it. */
    name: z.string(),
    /** Another of his goods may be meant. */
    sure: z.boolean(),
    /** Single pieces: 10 cartons of 24 are 240. */
    pieces: z.number().int().positive(),
    /** One piece, in the bill's money; 0 when no price could be read. */
    unit: z.number().nonnegative(),
    /** How many times its price is its total, as printed. A number was read wrong when it is not. */
    adds: z.boolean(),
});

export const heardBillSchema = z.object({
    supplier: z.string(),
    /** The bill's own number, to find the paper again. */
    no: z.string(),
    day: z.string().nullable(),
    currency: z.enum(["usd", "iqd", "aed"]).nullable(),
    total: z.number().positive().nullable(),
    lines: z.array(heardBillLine),
});
export type HeardBill = z.infer<typeof heardBillSchema>;
export type HeardBillLine = HeardBill["lines"][number];
