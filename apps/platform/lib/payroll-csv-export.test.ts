import { afterEach, describe, expect, it, vi } from "vitest";
import type { PayrollRecord } from "@/types/salary";
import { exportHistoryCSV } from "./payroll-csv-export";
import * as XLSX from "xlsx";
import { vaultRowsToCsv } from "./vault-utils";

/** Excel runs a cell that starts with = + - @ (security audit 24 Dec 2026, F-04 and C-11). */
afterEach(() => vi.restoreAllMocks());

describe("payroll CSV", () => {
    it("writes staff-typed names and notes as text, and signed amounts as numbers", () => {
        let text = "";
        vi.stubGlobal("Blob", class { constructor(parts: string[]) { text = parts.join(""); } });
        vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
        const record = { employee_id: "u1", net_salary: -5000, notes: "=HYPERLINK(1)" } as unknown as PayrollRecord;
        exportHistoryCSV([record], new Map([["u1", "@SUM(A1)"]]));
        expect(text).toContain("'@SUM(A1)");
        expect(text).toContain("'=HYPERLINK(1)");
        expect(text).toContain(",-5000,");
        vi.unstubAllGlobals();
    });
});

describe("vault CSV", () => {
    it("writes shopper-typed text as text, and keeps numbers and phones", () => {
        const csv = vaultRowsToCsv(XLSX, [{ customer_name: "=1+1", phone: "+9647701234567", price: -5000 }]);
        expect(csv).toContain("'=1+1");
        expect(csv).toContain(",+9647701234567,");
        expect(csv).toContain(",-5000");
        expect(csv).not.toContain("'-5000");
    });
});
