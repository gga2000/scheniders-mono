import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { doorCash } from "./dispatch-label";
import { computeRefundPayout, doorCashAmounts } from "./order-money";
import { primeReceiptAmount } from "./prime/shipment-payload";
import { primeSheet, waseetSheet, type CourierSheetOrder } from "./shipping/courier-sheets";
import { exportCellValue } from "./shipping/export-columns";
import type { Order } from "@/types/order";

const refund = (price: number, delivery_fee: number) =>
    ({ is_return: true, price, delivery_fee, payment_status: "cod" }) as unknown as Order;

describe("refund order amount: card and label agree", () => {
    it("deducts the 5,000 pickup fee exactly once", () => {
        const order = refund(-34750, 5000);
        expect(computeRefundPayout(order)).toBe(29750);
        expect(doorCash(order)).toEqual({ direction: "pay", amount: 29750 });
    });

    it("a fee-free refund pays the full amount", () => {
        expect(doorCash(refund(-36750, 0)).amount).toBe(36750);
    });
});

describe("every path that tells a courier about cash agrees (lib/order-money doorCashAmounts)", () => {
    const base = {
        order_id: "4030", customer_name: "زبون", phone: "07702770786", secondary_phone: "", city: "بغداد",
        governorate_code: "BGD", validated_governorate_code: undefined, address_details: "الكرادة",
        items: [{ name: "قلم", quantity: 1, price: 3000 }], notes: "", discount_amount: 0, payment_status: "cod",
        is_return: false, is_replacement: false, prime_district: null, is_test: false,
    };
    const cases: Array<[string, Partial<Order>]> = [
        ["a signed refund", { is_return: true, price: -34750, delivery_fee: 5000 }],
        ["a refund whose fee is more than its items", { is_return: true, price: -3000, delivery_fee: 5000 }],
        ["an older refund row with a positive price", { is_return: true, price: 44750, delivery_fee: 5000 }],
        ["a replacement that collects", { is_replacement: true, price: 10000, delivery_fee: 5000 }],
        ["a replacement that pays", { is_replacement: true, price: -12000, delivery_fee: 5000 }],
        ["a sale", { price: 20000, delivery_fee: 5000 }],
        ["a prepaid sale", { price: 20000, delivery_fee: 5000, payment_status: "prepaid" }],
    ];

    it.each(cases)("%s", (_, over) => {
        const order = { ...base, ...over } as unknown as Order & CourierSheetOrder;
        const { collect, pay } = doorCashAmounts(order);
        expect(collect === 0 || pay === 0).toBe(true);
        // The label: pay when it pays, otherwise collect (or prepaid at 0).
        const label = doorCash(order);
        expect(label.amount).toBe(label.direction === "pay" ? pay : collect);
        if (pay > 0) expect(label.direction).toBe("pay");
        // The Prime API's signed receipt.
        expect(primeReceiptAmount(order)).toBe(collect - pay);
        // The Prime and Al-Waseet files and the export's COD column collect the same.
        expect(primeSheet([order]).rows[0]["المبلغ عراقي"]).toBe(collect);
        expect(waseetSheet([order]).rows[0]["السعر مع التوصيل"]).toBe(collect);
        expect(exportCellValue(order, "cod_amount", { storeName: "متجر", phoneFormat: "local" })).toBe(collect);
        // Where the courier pays, both files' notes say what to pay; elsewhere they say nothing of it.
        const notes = [primeSheet([order]).rows[0]["ملاحظات"], waseetSheet([order]).rows[0]["الملاحظات"]];
        for (const note of notes) {
            if (pay > 0) expect(String(note).startsWith(`ادفع للزبون ${pay.toLocaleString("en-US")} د.ع`)).toBe(true);
            else expect(String(note)).not.toContain("ادفع للزبون");
        }
    });

    it("puts the pay instruction ahead of the shop's own note in the courier files", () => {
        const order = { ...base, is_return: true, price: -34750, delivery_fee: 5000, notes: "اتصل قبل" } as unknown as Order & CourierSheetOrder;
        expect(primeSheet([order]).rows[0]["ملاحظات"]).toBe("ادفع للزبون 29,750 د.ع - اتصل قبل");
        expect(waseetSheet([order]).rows[0]["الملاحظات"]).toBe("ادفع للزبون 29,750 د.ع - اتصل قبل");
    });
});

describe("every screen that shows the courier's cash reads it from doorCashAmounts", () => {
    const source = (file: string) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
    // Each once showed price + delivery_fee to collect on a refund.
    const readers = [
        "app/shipping-export/[batchId]/page.tsx",
        "lib/mcp/tools/delivery.ts",
        "components/orders/card/prime-resend-form.tsx",
        "components/orders/card/prime-resend-button.tsx",
        "components/orders/card/prime-call-band.tsx",
        "hooks/use-prime-board.ts",
        "components/orders/card/prime-parcel-panel.tsx",
        "components/orders/prime-transit-row.tsx",
    ];

    // A Prime reader goes through primeCollectIqd (lib/prime/pay-placeholder),
    // which reads doorCashAmounts and also counts 0 for the 1 IQD placeholder
    // on a parcel where the driver pays the customer (Money N-04).
    it.each(readers)("%s", (file) => {
        const src = source(file);
        expect(src).toMatch(/doorCashAmounts\(\w+\)\.collect|primeCollectIqd\(/);
        expect(src).not.toMatch(/computeCodAmount/);
    });

    it("primeCollectIqd reads the cash at the door from doorCashAmounts", () => {
        expect(source("lib/prime/pay-placeholder.ts")).toMatch(/doorCashAmounts\(\w+\)/);
    });

    it("every Prime reader that sums or shows Prime's receipt amount counts it through primeCollectIqd", () => {
        for (const file of [
            "hooks/use-prime-board.ts",
            "components/orders/card/prime-parcel-panel.tsx",
            "components/orders/prime-transit-row.tsx",
            "hooks/use-prime-month-report.ts",
            "lib/prime/money-watch.ts",
        ]) {
            expect(source(file), file).toMatch(/primeCollectIqd\(/);
        }
    });

    it("the Prime board, month report and daily summary read the refund flags doorCashAmounts needs", () => {
        expect(source("hooks/use-prime-shipments.ts")).toMatch(/const ORDER_COLUMNS = "[^"]*\bis_return\b[^"]*\bis_replacement\b/);
        expect(source("hooks/use-prime-month-report.ts")).toMatch(/const ORDER_COLUMNS = "[^"]*\bis_return\b[^"]*\bis_replacement\b/);
        expect(source("lib/prime/money-watch.ts")).toMatch(/orders!inner\([^)]*\bis_return\b[^)]*\bis_replacement\b/);
    });
});
