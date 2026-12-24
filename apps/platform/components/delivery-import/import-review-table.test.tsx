import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { translations } from "@/lib/i18n";
import type { MatchedRow, ParsedPDFRow } from "@/types/delivery-import";
import type { Order } from "@/types/order";
import { ImportReviewTable } from "./import-review-table";

// The split window's server action pulls server-only code; no test here splits.
vi.mock("@/app/actions/orders", () => ({ splitOrderAction: vi.fn() }));

/*
 * The review table builds labels from data (category, filter, match method)
 * and from amounts. On the Arabic page nothing may show a raw key or the old
 * English copy, and amounts keep Latin digits.
 */

function pdfRow(rowNumber: number, over: Partial<ParsedPDFRow> = {}): ParsedPDFRow {
    return {
        rowNumber,
        storeName: "shop",
        shipmentNumber: `S${rowNumber}`,
        address: "بغداد",
        phone: "07700000000",
        shipmentAmount: 25000,
        deliveryFee: 5000,
        netToMerchant: 20000,
        status: "تم التسليم",
        itemCount: 1,
        entryDate: "2026-11-15",
        notes: "",
        isNegative: false,
        isPriceChanged: false,
        isPartialDelivery: false,
        isReorder: false,
        ...over,
    };
}

const order = { order_id: "100001", customer_name: "علي", phone: "07700000000", price: 30000, status: "in_transit" } as Order;

const matches: MatchedRow[] = [
    { pdfRow: pdfRow(1), order, category: "amount_mismatch", matchDetails: "", matchedBy: "order_id" },
    { pdfRow: pdfRow(2), order: null, category: "not_found", matchDetails: "", matchedBy: "none" },
    { pdfRow: pdfRow(3), order: { ...order, status: "delivered" } as Order, category: "already_delivered", matchDetails: "", matchedBy: "phone" },
];

afterEach(cleanup);

function renderTable() {
    render(
        <LanguageProvider>
            <ImportReviewTable
                matches={matches}
                selectedRows={new Set()}
                onToggleRow={vi.fn()}
                onSelectAllClean={vi.fn()}
                onDeselectAll={vi.fn()}
                resolutions={new Map()}
                onResolve={vi.fn()}
                onClearResolution={vi.fn()}
                onBulkResolve={vi.fn()}
            />
        </LanguageProvider>,
    );
}

describe("ImportReviewTable in Arabic", () => {
    it("shows no raw keys or English labels, with the row options open", () => {
        renderTable();
        fireEvent.click(screen.getByText("S1"));
        fireEvent.click(screen.getByRole("button", { name: /إظهار .*\(1\)/ }));
        const text = document.body.textContent ?? "";
        expect(text).not.toContain("deliveryImport.");
        for (const english of ["Clean Match", "Amount Mismatch", "Resolve This Row", "Skip this row", "PDF Data", "Export CSV", "Matched By"]) {
            expect(text).not.toContain(english);
        }
        expect(text).toContain("25,000");
        expect(text).not.toMatch(/[٠-٩]/);
    });
});

describe("bulk resolving (audit OR-5, OR-6)", () => {
    const sale = { ...order, price: 30_000, delivery_fee: 5_000, payment_status: "cod" } as Order;
    const rows: MatchedRow[] = [
        { pdfRow: pdfRow(1), order: sale, category: "amount_mismatch", matchDetails: "", matchedBy: "order_id" },
        { pdfRow: pdfRow(2), order: { ...sale, payment_status: "prepaid" } as Order, category: "amount_mismatch", matchDetails: "", matchedBy: "order_id" },
        { pdfRow: pdfRow(3, { isPartialDelivery: true }), order: sale, category: "partial_delivery", matchDetails: "", matchedBy: "order_id" },
    ];
    const show = () => {
        const onBulkResolve = vi.fn();
        render(
            <LanguageProvider>
                <ImportReviewTable matches={rows} selectedRows={new Set()} onToggleRow={vi.fn()} onSelectAllClean={vi.fn()} onDeselectAll={vi.fn()} resolutions={new Map()} onResolve={vi.fn()} onClearResolution={vi.fn()} onBulkResolve={onBulkResolve} />
            </LanguageProvider>,
        );
        return onBulkResolve;
    };

    it("leaves a partial delivery for a person, and keeps a paid order's price", () => {
        const onBulkResolve = show();
        fireEvent.click(screen.getByRole("button", { name: translations.ar["deliveryImport.bulk.resolveAll"] }));
        expect(onBulkResolve).toHaveBeenCalledWith([
            { rowNumber: 1, action: "process_with_pdf_price" },
            { rowNumber: 2, action: "process_with_system_price" },
        ]);
        expect((screen.getAllByRole("checkbox")[1] as HTMLInputElement).disabled).toBe(false);
    });

    it("a partial delivery cannot be ticked before it is settled, and offers the split window", () => {
        show();
        fireEvent.click(screen.getByText("S3"));
        expect(screen.getByRole("button", { name: translations.ar["orders.tip.splitOrder"] })).toBeTruthy();
        const row = screen.getByText("S3").closest("tr");
        expect((row?.querySelector("input[type=checkbox]") as HTMLInputElement).disabled).toBe(true);
    });

    it("shows the cash at the door as the system amount: price plus delivery", () => {
        show();
        expect(screen.getAllByText("35,000").length).toBeGreaterThan(0);
    });
});
