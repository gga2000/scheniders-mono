import { describe, expect, it } from "vitest";
import {
    arabicMonth,
    baghdadMonth,
    buildMonthlyInvoice,
    chargeKind,
    monthlyInvoiceDocument,
    monthRange,
    openingBalanceFrom,
    recentMonths,
    type InvoiceTransaction,
} from "./monthly-invoice";

function tx(partial: Partial<InvoiceTransaction>): InvoiceTransaction {
    return {
        type: "charge",
        amount_iqd: 0,
        balance_after_iqd: 0,
        description: null,
        reference_id: null,
        payment_method: null,
        created_at: "2026-11-05T10:00:00Z",
        ...partial,
    };
}

describe("monthly invoice dates", () => {
    it("uses Baghdad time for month edges", () => {
        expect(monthRange("2026-11")).toEqual({ start: "2026-10-31T21:00:00.000Z", end: "2026-11-30T21:00:00.000Z" });
        expect(monthRange("2026-12").end).toBe("2026-12-31T21:00:00.000Z");
        // 22:30 UTC on 31 Oct is already 1 Nov in Baghdad.
        expect(baghdadMonth(new Date("2026-10-31T22:30:00Z"))).toBe("2026-11");
    });

    it("lists recent months newest first, across a year end", () => {
        expect(recentMonths(new Date("2027-02-10T12:00:00Z"), 4)).toEqual(["2027-02", "2027-01", "2026-12", "2026-11"]);
    });

    it("leaves out months before the shop was made", () => {
        const now = new Date("2026-11-16T12:00:00Z");
        expect(recentMonths(now, 6, new Date("2026-11-08T18:36:00Z"))).toEqual(["2026-11"]);
        // 22:00 UTC on 30 Sep is already 1 Oct in Baghdad.
        expect(recentMonths(now, 6, new Date("2026-09-30T22:00:00Z"))).toEqual(["2026-11", "2026-10"]);
        expect(recentMonths(now, 3, new Date("2025-01-01T00:00:00Z"))).toEqual(["2026-11", "2026-10", "2026-09"]);
    });

    it("names the month in Iraqi Arabic", () => {
        expect(arabicMonth("2026-11")).toBe("تشرين الثاني 2026");
    });
});

describe("buildMonthlyInvoice", () => {
    it("groups every fee the billing functions write and keeps top-ups apart", () => {
        const inv = buildMonthlyInvoice({
            month: "2026-11",
            storeName: "متجر",
            displayId: 100095,
            openingBalance: 0,
            transactions: [
                tx({ type: "topup", amount_iqd: 25000, balance_after_iqd: 25000, payment_method: "qi_card", created_at: "2026-11-03T08:00:00Z" }),
                tx({ amount_iqd: -9000, balance_after_iqd: 16000, description: "Monthly subscription - starter", created_at: "2026-11-03T09:00:00Z" }),
                tx({ amount_iqd: -55, balance_after_iqd: 15945, description: "Delivered order 4261102017", reference_id: "delivered:a" }),
                tx({ amount_iqd: -55, balance_after_iqd: 15890, description: "Delivered order 4261102018", reference_id: "delivered:b" }),
                tx({ amount_iqd: -30, balance_after_iqd: 15860, description: "WhatsApp confirmation 4261102017" }),
                tx({ amount_iqd: -80, balance_after_iqd: 15780, description: "WhatsApp offer 4261102018", created_at: "2026-11-20T10:00:00Z" }),
            ],
        });
        expect(inv.number).toBe("100095-2026-11");
        expect(inv.lines).toEqual([
            { kind: "monthly", count: 1, total: 9000 },
            { kind: "delivered", count: 2, total: 110 },
            { kind: "whatsappConfirm", count: 1, total: 30 },
            { kind: "whatsappOffer", count: 1, total: 80 },
        ]);
        expect(inv.charged).toBe(9220);
        expect(inv.topups).toEqual([{ at: "2026-11-03T08:00:00Z", amount: 25000, method: "qi_card" }]);
        expect(inv.closingBalance).toBe(15780);
        // Opening + top-ups − fees = closing: the page always adds up.
        expect(inv.openingBalance + 25000 - inv.charged).toBe(inv.closingBalance);
    });

    it("carries the balance through a month with no movements", () => {
        const inv = buildMonthlyInvoice({ month: "2026-12", storeName: "s", displayId: null, openingBalance: 4200, transactions: [] });
        expect(inv.lines).toEqual([]);
        expect(inv.charged).toBe(0);
        expect(inv.closingBalance).toBe(4200);
        expect(inv.number).toBe("0-2026-12");
    });

    it("a gift row (free days) adds no money and never sets the closing balance", () => {
        // The gift read 1,000 just before a 55 fee wrote; it sorts last but its balance is stale.
        const inv = buildMonthlyInvoice({
            month: "2026-11",
            storeName: "s",
            displayId: 1,
            openingBalance: 1000,
            transactions: [
                tx({ amount_iqd: -55, balance_after_iqd: 945, description: "Delivered order 1", created_at: "2026-11-05T10:00:00Z" }),
                tx({ type: "gift", amount_iqd: 0, balance_after_iqd: 1000, description: "Gift: 7 free trial days", created_at: "2026-11-05T10:00:01Z" }),
            ],
        });
        expect(inv.charged).toBe(55);
        expect(inv.otherCredits).toBe(0);
        expect(inv.topups).toEqual([]);
        expect(inv.closingBalance).toBe(945);
        // A month with only a gift keeps the opening balance.
        const quiet = buildMonthlyInvoice({
            month: "2026-12",
            storeName: "s",
            displayId: 1,
            openingBalance: 945,
            transactions: [tx({ type: "gift", amount_iqd: 0, balance_after_iqd: 1000, created_at: "2026-12-02T10:00:00Z" })],
        });
        expect(quiet.closingBalance).toBe(945);
    });

    it("reads amounts that arrive as strings from numeric columns", () => {
        const inv = buildMonthlyInvoice({
            month: "2026-11",
            storeName: "s",
            displayId: 1,
            openingBalance: 100,
            transactions: [tx({ amount_iqd: "-55" as unknown as number, balance_after_iqd: "45" as unknown as number, description: "Delivered order 1" })],
        });
        expect(inv.charged).toBe(55);
        expect(inv.closingBalance).toBe(45);
    });

    it("shows plan upgrades and add-ons on their own line, and fees given back for undone deliveries apart", () => {
        const inv = buildMonthlyInvoice({
            month: "2026-11",
            storeName: "s",
            displayId: 1,
            openingBalance: 50_000,
            transactions: [
                tx({ amount_iqd: -8000, balance_after_iqd: 42_000, description: "Plan upgrade to growth plan (rest of this month)" }),
                tx({ amount_iqd: -2500, balance_after_iqd: 39_500, description: "Add-on extra_member x1 (rest of this month)" }),
                tx({ amount_iqd: -55, balance_after_iqd: 39_445, description: "Delivered order 4370", reference_id: "delivered:o1" }),
                tx({ type: "refund", amount_iqd: 55, balance_after_iqd: 39_500, description: "Delivered order 4370 undone", reference_id: "delivered:o1#1" }),
                tx({ type: "adjustment", amount_iqd: 1000, balance_after_iqd: 40_500, description: "Staff correction" }),
            ],
        });
        expect(inv.lines).toEqual([
            { kind: "planChange", count: 2, total: 10_500 },
            { kind: "delivered", count: 1, total: 55 },
        ]);
        expect(inv.feeRefunds).toEqual({ count: 1, total: 55 });
        expect(inv.otherCredits).toBe(1000);
        // Opening + credits − fees = closing.
        expect(inv.openingBalance + inv.feeRefunds.total + inv.otherCredits - inv.charged).toBe(inv.closingBalance);
        const html = monthlyInvoiceDocument(inv);
        expect(html).toContain("ترقية الباقة والإضافات، باقي الشهر (2)");
        expect(html).toContain("رسوم طلبات رجعت بعد التسليم (1)");
    });

    it("sums professional product photos on a line of their own", () => {
        const inv = buildMonthlyInvoice({
            month: "2026-11",
            storeName: "s",
            displayId: 1,
            openingBalance: 1000,
            transactions: [
                tx({ amount_iqd: -100, balance_after_iqd: 900, description: "AI product photo", reference_id: "photo_edit:p1" }),
                tx({ amount_iqd: -100, balance_after_iqd: 800, description: "AI product photo", reference_id: "photo_edit:p2" }),
            ],
        });
        expect(inv.lines).toEqual([{ kind: "photoEdit", count: 2, total: 200 }]);
        expect(monthlyInvoiceDocument(inv)).toContain("صور منتجات احترافية (2)");
    });

    it("files unknown charges under other fees instead of dropping them", () => {
        expect(chargeKind("Something new")).toBe("other");
        expect(chargeKind(null)).toBe("other");
        expect(chargeKind("Order charge")).toBe("orderCharge");
    });
});

describe("invoice sums on rows that share one time (written before 24 Dec 2026)", () => {
    it("closes on opening + the month's amounts, whatever order tied rows come in", () => {
        // A top-up that paid the month: one transaction, one created_at.
        const topup = tx({ type: "topup", amount_iqd: 25_000, balance_after_iqd: 25_000, payment_method: "qi_card" });
        const month = tx({ amount_iqd: -9000, balance_after_iqd: 16_000, description: "Monthly subscription - starter plan" });
        for (const transactions of [[topup, month], [month, topup]]) {
            const inv = buildMonthlyInvoice({ month: "2026-11", storeName: "s", displayId: 1, openingBalance: 0, transactions });
            expect(inv.closingBalance).toBe(16_000);
        }
    });

    it("opens on the newest row with a time of its own, plus the rows after it", () => {
        const rows = [
            { amount_iqd: 25_000, balance_after_iqd: 25_500, created_at: "2026-10-30T10:00:00Z" },
            { amount_iqd: -9000, balance_after_iqd: 16_500, created_at: "2026-10-30T10:00:00Z" },
            { amount_iqd: -55, balance_after_iqd: 500, created_at: "2026-10-29T10:00:00Z" },
        ];
        expect(openingBalanceFrom(rows, false)).toBeNull(); // the last read row may be tied with the next one
        expect(openingBalanceFrom([...rows, { amount_iqd: 555, balance_after_iqd: 555, created_at: "2026-10-28T10:00:00Z" }], false)).toBe(16_500);
        expect(openingBalanceFrom(rows, true)).toBe(16_500);
        expect(openingBalanceFrom(rows.slice(0, 2), true)).toBe(16_000); // the whole ledger: its sum
        expect(openingBalanceFrom([], true)).toBe(0);
    });
});

describe("a top-up our staff took back", () => {
    const inv = buildMonthlyInvoice({
        month: "2026-11",
        storeName: "s",
        displayId: 1,
        openingBalance: 1000,
        transactions: [
            tx({ type: "topup", amount_iqd: 50_000, balance_after_iqd: 51_000, payment_method: "manual" }),
            tx({ type: "adjustment", amount_iqd: -50_000, balance_after_iqd: 1000, description: "Taken back: wrong shop", reference_id: "take_back:t1", created_at: "2026-11-05T10:05:00Z" }),
            tx({ amount_iqd: -55, balance_after_iqd: 945, description: "Delivered order 1", created_at: "2026-11-06T10:00:00Z" }),
        ],
    });

    it("is its own wallet line, never a fee", () => {
        expect(inv.charged).toBe(55);
        expect(inv.lines).toEqual([{ kind: "delivered", count: 1, total: 55 }]);
        expect(inv.takenBack).toBe(50_000);
        expect(inv.closingBalance).toBe(945);
        const html = monthlyInvoiceDocument(inv);
        expect(html).toContain("شحن رجعناه");
        expect(html).toContain("−50,000 د.ع");
        expect(html).not.toContain("wrong shop");
        expect(html).not.toContain("رسوم أخرى");
    });
});

describe("monthlyInvoiceDocument", () => {
    it("prints the store, the period and the totals, and escapes the store name", () => {
        const html = monthlyInvoiceDocument(
            buildMonthlyInvoice({
                month: "2026-11",
                storeName: "<b>متجر</b>",
                displayId: 100095,
                openingBalance: 0,
                transactions: [
                    tx({ type: "topup", amount_iqd: 25000, balance_after_iqd: 25000, payment_method: "qi_card" }),
                    tx({ amount_iqd: -9000, balance_after_iqd: 16000, description: "Monthly subscription - starter" }),
                ],
            }),
        );
        expect(html).toContain('<html lang="ar" dir="rtl">');
        expect(html).toContain("&lt;b&gt;متجر&lt;/b&gt; (#100095)");
        expect(html).not.toContain("<b>متجر</b>");
        expect(html).toContain("تشرين الثاني 2026");
        expect(html).toContain("الاشتراك الشهري");
        expect(html).toContain("كي كارد");
        expect(html).toContain("16,000 د.ع");
        expect(html).toContain("لا توجد ضريبة");
        // Until our team sets the legal name, the brand heads the page.
        expect(html).toContain('<div class="brand">فيرمي</div>');
    });

    it("is headed by the legal name our team set", () => {
        const inv = buildMonthlyInvoice({ month: "2026-11", storeName: "s", displayId: 1, openingBalance: 0, transactions: [] });
        expect(monthlyInvoiceDocument(inv, "شركة فيرمي")).toContain('<div class="brand">شركة فيرمي</div>');
    });
});
