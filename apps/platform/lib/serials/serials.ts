import { z } from "zod";
import { isStickerCode, soldBy, stickerCodeFromScan, type UnitLine } from "@scheniders/shared";

/**
 * Serial number per piece (many-item board, idea 20). A product with
 * `track_serials` gets one number written per piece sold, kept in the table
 * order_serials by order line (product + size). This module holds the rules;
 * hooks/use-order-serials.ts reads and writes.
 */

/** Longest number the database keeps (an IMEI is 15, most serials are under 20). */
export const SERIAL_MAX = 64;

/** The most a box takes for one number: a scanned sticker arrives as its link, shop address and all. */
export const SERIAL_SCAN_MAX = 200;

/** Arabic-Indic and Persian digits as typed on an Arabic keyboard. */
function asciiDigits(value: string): string {
    return value.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
}

/**
 * Two spellings of one number share a key: digits, letter case, spaces and
 * separators do not count. Mirrors public.serial_fold in the database.
 */
export function serialKey(serial: string): string {
    return asciiDigits(serial).replace(/[\s._:/-]/g, "").toUpperCase();
}

/** A scanned or typed number as it is kept (a sticker's link as its code); null when there is nothing in it. */
export function cleanSerial(raw: string): string | null {
    const serial = stickerCodeFromScan(raw) ?? asciiDigits(raw).trim();
    return serial.length <= SERIAL_MAX && serialKey(serial) !== "" ? serial : null;
}

/** The code of a Fermi sticker, scanned as its link or typed by hand; null for a number that cannot be one. */
export function stickerCodeOf(raw: string): string | null {
    const code = stickerCodeFromScan(raw) ?? serialKey(raw);
    return isStickerCode(code) ? code : null;
}

/** A scanner types letters as the computer's keyboard is set: Arabic letters are a Latin code read with the keyboard on Arabic. */
export function typedOnArabicKeys(raw: string): boolean {
    return /[\u0621-\u064A]/.test(raw);
}

export const ORDER_SERIAL_COLUMNS = "order_id, product_id, variant_id, serial, added_at";

const orderSerialRowSchema = z.object({
    order_id: z.string(),
    product_id: z.string(),
    variant_id: z.string().nullable(),
    serial: z.string(),
    added_at: z.string(),
});
export type OrderSerial = z.infer<typeof orderSerialRowSchema>;

export function readOrderSerials(rows: unknown): OrderSerial[] {
    return z.array(orderSerialRowSchema).parse(rows);
}

/** What names the numbers of one order line: its product and size. */
export interface SerialLine extends UnitLine {
    product_id?: string | null;
    variant_id?: string | null;
    quantity: number;
}

export function serialLineKey(line: Pick<SerialLine, "product_id" | "variant_id">): string {
    return `${line.product_id ?? ""}|${line.variant_id ?? ""}`;
}

/** Whether every piece of this line should carry a number: a tracked product, sold by the piece. */
export function needsSerials(line: SerialLine, tracked: ReadonlySet<string>): boolean {
    return !!line.product_id && tracked.has(line.product_id) && soldBy(line) === null;
}

/**
 * An order's numbers spread over its lines, by line index. Two lines of one
 * product and size (a new box and an open one) share the product's numbers:
 * each takes up to its quantity, in order, and the last keeps what is over.
 * `loose` are numbers whose product is no longer on the order.
 */
export function serialsByLine(lines: readonly SerialLine[], rows: readonly OrderSerial[]): { byLine: string[][]; loose: OrderSerial[] } {
    const pool = new Map<string, string[]>();
    for (const row of rows) pool.set(serialLineKey(row), [...(pool.get(serialLineKey(row)) ?? []), row.serial]);
    const lastOf = new Map(lines.map((line, index) => [serialLineKey(line), index]));
    const byLine = lines.map((line, index) => {
        const key = serialLineKey(line);
        const mine = pool.get(key);
        if (!mine) return [];
        return mine.splice(0, lastOf.get(key) === index ? mine.length : line.quantity);
    });
    return { byLine, loose: rows.filter((row) => !lastOf.has(serialLineKey(row))) };
}
