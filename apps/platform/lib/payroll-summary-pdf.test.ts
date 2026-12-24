import { describe, it, expect } from "vitest";
import { generatePayrollSummaryPDF } from "./payroll-summary-pdf";
import { payrollEmployees } from "../stories/payroll-fixtures";

// Guards the jsPDF 4 + jspdf-autotable pairing: the summary must still render
// to a real PDF after a major upgrade of either library.
describe("generatePayrollSummaryPDF", () => {
    it("renders a PDF for an empty period", async () => {
        const blob = await generatePayrollSummaryPDF([], "2026-11-01", "2026-11-30", "Noor");
        const head = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).slice(0, 5));
        expect(head).toBe("%PDF-");
        expect(blob.size).toBeGreaterThan(1000);
    });

    // jsPDF writes page text uncompressed, one (string) per piece.
    const textOf = async (shopName: string) => {
        const blob = await generatePayrollSummaryPDF(payrollEmployees, "2026-10-01", "2026-10-31", shopName);
        return new TextDecoder("latin1").decode(await blob.arrayBuffer());
    };

    it("shows what was owed before, so gross + owed - deductions = net (PT-18)", async () => {
        const text = await textOf("Noor");
        expect(text).toMatch(/\(Owed( Before)?\)/);
        expect(text).toContain("(150,000)");
    });

    it("names the shop, and falls back to a plain title for a name the font cannot print (PT-18)", async () => {
        expect(await textOf("Noor")).toContain("(Noor)");
        const arabic = await textOf("بيت الحقائب");
        expect(arabic).toContain("(Payroll)");
        expect(arabic).not.toMatch(/schneider/i);
    });
});
