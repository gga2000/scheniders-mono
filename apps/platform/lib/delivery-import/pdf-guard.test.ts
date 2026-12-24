// @vitest-environment node
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { assertReadablePdf, MAX_PDF_BYTES, StatementFileError } from "./pdf-guard";

/** Security audit 24 Dec 2026, C-04: a small file that unpacks to hundreds of MB. */
function pdf(...streams: Buffer[]): Buffer {
    const parts: Buffer[] = [Buffer.from("%PDF-1.4\n")];
    streams.forEach((stream, i) => {
        parts.push(Buffer.from(`${i + 4} 0 obj\n<</Length ${stream.length}/Filter/FlateDecode>>\nstream\n`), stream, Buffer.from("\nendstream\nendobj\n"));
    });
    return Buffer.concat(parts);
}

const packed = (megabytes: number) => deflateSync(Buffer.alloc(megabytes * 1024 * 1024, " "), { level: 9 });

describe("assertReadablePdf", () => {
    it("reads a normal statement", () => {
        expect(() => assertReadablePdf(pdf(deflateSync(Buffer.from("BT (statement) Tj ET")), packed(1)))).not.toThrow();
    });

    it("refuses one stream that unpacks to far more than a page", () => {
        const file = pdf(packed(20));
        expect(file.length).toBeLessThan(30_000);
        expect(() => assertReadablePdf(file)).toThrow(StatementFileError);
    });

    it("refuses many streams that add up to too much", () => {
        expect(() => assertReadablePdf(pdf(...Array.from({ length: 10 }, () => packed(3))))).toThrow(StatementFileError);
    });

    it("leaves streams it cannot unpack (pictures) to the reader", () => {
        expect(() => assertReadablePdf(pdf(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])))).not.toThrow();
    });

    it("refuses a file that is too big or is not a PDF", () => {
        expect(() => assertReadablePdf(Buffer.concat([Buffer.from("%PDF-1.4"), Buffer.alloc(MAX_PDF_BYTES)]))).toThrow(StatementFileError);
        expect(() => assertReadablePdf(Buffer.from("PK\u0003\u0004 zip"))).toThrow(StatementFileError);
    });
});
