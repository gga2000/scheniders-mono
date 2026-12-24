import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanSerial, needsSerials, serialKey, serialsByLine, type OrderSerial } from "./serials";

const row = (product_id: string, serial: string, variant_id: string | null = null): OrderSerial => ({
    order_id: "o1", product_id, variant_id, serial, added_at: "2026-12-24T10:00:00Z",
});

describe("serialKey", () => {
    it("reads one number the same however it is typed", () => {
        for (const typed of ["SN-7741-A", "sn 7741 a", "SN_7741.A", "sn٧٧٤١a", "SN:7741/A"]) expect(serialKey(typed)).toBe("SN7741A");
    });

    it("folds the same characters as public.serial_fold", () => {
        const dir = join(__dirname, "../../../../packages/supabase/migrations");
        const file = readdirSync(dir).find((f) => f.endsWith("_order_serials.sql"));
        const sql = readFileSync(join(dir, file ?? ""), "utf8");
        expect(sql).toContain("translate(_serial, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[[:space:]._:/-]', '', 'g')");
        expect(serialKey("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹")).toBe("01234567890123456789");
    });
});

describe("cleanSerial", () => {
    it("keeps the number as written, with plain digits", () => {
        expect(cleanSerial(" SN-٧٧٤١-A ")).toBe("SN-7741-A");
    });
    it("refuses nothing, only separators, and too long", () => {
        expect(cleanSerial("  ")).toBeNull();
        expect(cleanSerial("--- .")).toBeNull();
        expect(cleanSerial("9".repeat(65))).toBeNull();
    });
});

describe("needsSerials", () => {
    const tracked = new Set(["phone"]);
    it("asks only for tracked products sold by the piece", () => {
        expect(needsSerials({ product_id: "phone", quantity: 1 }, tracked)).toBe(true);
        expect(needsSerials({ product_id: "case", quantity: 1 }, tracked)).toBe(false);
        expect(needsSerials({ product_id: null, quantity: 1 }, tracked)).toBe(false);
        expect(needsSerials({ product_id: "phone", quantity: 2, unit: "kg", unit_step: 0.25 }, tracked)).toBe(false);
    });
});

describe("serialsByLine", () => {
    it("puts each number on its product and size", () => {
        const { byLine, loose } = serialsByLine(
            [{ product_id: "phone", variant_id: "black", quantity: 2 }, { product_id: "phone", variant_id: "white", quantity: 1 }],
            [row("phone", "B1", "black"), row("phone", "W1", "white"), row("phone", "B2", "black"), row("gone", "X")],
        );
        expect(byLine).toEqual([["B1", "B2"], ["W1"]]);
        expect(loose.map((r) => r.serial)).toEqual(["X"]);
    });
    it("shares one product's numbers between a new line and an open-box line, losing none", () => {
        const lines = [{ product_id: "phone", quantity: 1 }, { product_id: "phone", quantity: 1 }];
        expect(serialsByLine(lines, [row("phone", "1"), row("phone", "2"), row("phone", "3")]).byLine).toEqual([["1"], ["2", "3"]]);
    });
});
