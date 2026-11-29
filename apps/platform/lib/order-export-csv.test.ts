import { describe, it, expect, vi, afterEach } from "vitest";
import type { Order } from "@/types/order";
import { exportOrdersToCSV, formatOrderRow, generateExportFilename, orderExportHeaders } from "./order-export-utils";
import { csvCell, tsvCell } from "./customer-csv";
import { translations, type Locale } from "./i18n";
import type { ReportTranslate } from "./order-report-text";

/**
 * ARCH-4 guard for the CSV export.
 *
 * Cells were wrapped in quotes without escaping the quotes inside them, so one
 * `"` in a customer name or address closed the field early and shifted every
 * following column on that row. No live order contains a quote today, which is
 * why it had not surfaced — but 11 real orders contain newlines, which survive
 * only because the value is quoted, so the quoting has to be right.
 *
 * The export uses the shared `csvCell` / `tsvCell` (lib/customer-csv), which
 * also stop a shopper-typed value from running as a spreadsheet formula.
 */
const translator = (locale: Locale): ReportTranslate => (key) => translations[locale][key] ?? key;
const ar = { t: translator("ar"), locale: "ar" as const };
const en = { t: translator("en"), locale: "en" as const };

function order(partial: Partial<Order>): Order {
    return {
        id: "id",
        created_at: "2026-09-01T00:00:00.000Z",
        order_id: "1260901001",
        customer_name: "أحمد",
        phone: "07701234567",
        city: "بغداد",
        items: [{ name: "شاورما", quantity: 2, price: 6000 }],
        price: 12000,
        status: "delivered",
        payment_status: "cod",
        is_return: false,
        ...partial,
    } as Order;
}

describe("CSV cell quoting", () => {
    it("doubles an embedded quote instead of ending the field", () => {
        expect(csvCell('احمد "ابو علي"')).toBe('"احمد ""ابو علي"""');
    });

    it("keeps a comma inside one field", () => {
        const cell = csvCell("شارع الرشيد, قرب الجامع");
        expect(cell.split('","').length).toBe(1);
        expect(cell).toBe('"شارع الرشيد, قرب الجامع"');
    });

    it("turns a shopper-typed formula into plain text", () => {
        expect(csvCell("=HYPERLINK(\"http://x\",\"click\")")).toBe('"\'=HYPERLINK(""http://x"",""click"")"');
        expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
        expect(csvCell("-2+3")).toBe("'-2+3");
        // A phone in +964 form is data, not a formula.
        expect(csvCell("+9647701234567")).toBe("+9647701234567");
    });

    it("keeps a TSV cell on one cell and one row, formula-safe", () => {
        expect(tsvCell("=1+1")).toBe("'=1+1");
        expect(tsvCell("سطر\nثاني\tثالث")).toBe("سطر ثاني ثالث");
    });

    it("keeps a newline inside one quoted field", () => {
        expect(csvCell("سطر\nثاني")).toBe('"سطر\nثاني"');
    });

    it("renders a row with the same column count as the header", () => {
        const headers = orderExportHeaders(ar.t);
        const row = formatOrderRow(order({ customer_name: 'اسم "مقتبس"', address_details: "شارع, رقم 5" }), ar);
        expect(row.length).toBe(headers.length);
        // The line still parses back as exactly that many fields.
        const line = row.map(csvCell).join(",");
        const fields = line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)?.filter((f) => f !== "") ?? [];
        expect(fields.length).toBe(headers.length);
    });

    it("formats items without a trailing space", () => {
        // The duplicate implementation in use-order-crud appended one, so the two
        // exports produced different files for the same order.
        const row = formatOrderRow(order({}), ar);
        expect(row[5]).toBe("شاورما x2");
    });
});

describe("orders CSV in the app's language (new-merchant test, 29 Nov 2026)", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("writes Arabic headers, status and payment names for an Arabic app", () => {
        expect(orderExportHeaders(ar.t)).toEqual([
            "رقم الطلب", "الزبون", "الهاتف", "المحافظة", "العنوان", "المنتجات",
            "التوصيل (د.ع)", "المجموع مع التوصيل (د.ع)", "الحالة", "الدفع", "التاريخ",
        ]);
        const row = formatOrderRow(order({ status: "no_response", city: "", governorate_code: "NAS" }), ar);
        expect(row[3]).toBe("ذي قار");
        expect(row[8]).toBe("لم يرد");
        expect(row[9]).toBe("الدفع عند الاستلام");
    });

    it("stays English for an English app, governorates named in English", () => {
        expect(orderExportHeaders(en.t)[7]).toBe("Total with delivery (IQD)");
        const row = formatOrderRow(order({}), en);
        expect(row[3]).toBe("Baghdad");
        expect(row[8]).toBe("Delivered");
        expect(row[9]).toBe("Cash on Delivery");
    });

    it("totals what the customer pays, delivery included, beside the delivery itself", () => {
        const row = formatOrderRow(order({ price: 35000, delivery_fee: 5000 }), ar);
        expect(row[6]).toBe(5000);
        expect(row[7]).toBe(40000);
        // A refund lists the cash handed back, as its card does.
        const refund = formatOrderRow(order({ is_return: true, price: -30000, delivery_fee: 5000, status: "refund_delivered" }), ar);
        expect(refund[7]).toBe(-25000);
    });

    it("dates the order on Baghdad's calendar", () => {
        expect(formatOrderRow(order({ created_at: "2026-11-29T22:30:00.000Z" }), ar)[10]).toBe("30/11/2026");
    });

    it("names a file after the Baghdad day it was made", () => {
        // 01:30 on 30 Nov in Baghdad is still the 29th in UTC.
        expect(generateExportFilename("orders_export", "csv", Date.parse("2026-11-29T22:30:00Z"))).toBe("orders_export_2026-11-30.csv");
        expect(generateExportFilename("orders_export", "csv", Date.parse("2026-11-30T20:59:59Z"))).toBe("orders_export_2026-11-30.csv");
        expect(generateExportFilename("operational_report", "xls", Date.parse("2026-11-30T21:00:00Z"))).toBe("operational_report_2026-12-01.xls");
    });

    it("downloads UTF-8 with a byte-order mark, so Excel opens Arabic as Arabic, and keeps a refund a number", async () => {
        // jsdom has no object URLs: catch the file the export hands the browser.
        const files: Blob[] = [];
        const names: string[] = [];
        const { createObjectURL, revokeObjectURL } = URL;
        URL.createObjectURL = (file: Blob | MediaSource) => {
            if (file instanceof Blob) files.push(file);
            return "blob:orders";
        };
        URL.revokeObjectURL = () => {};
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            names.push(this.download);
        });
        // Made at 01:30 on 30 Nov, Baghdad time.
        vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-29T22:30:00Z") });
        try {
            exportOrdersToCSV([order({ is_return: true, price: -30000, delivery_fee: 5000, status: "refund_delivered" })], ar);
        } finally {
            vi.useRealTimers();
            URL.createObjectURL = createObjectURL;
            URL.revokeObjectURL = revokeObjectURL;
        }

        expect(names).toEqual(["orders_export_2026-11-30.csv"]);
        expect(files).toHaveLength(1);
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
        const text = new TextDecoder().decode(bytes);
        expect(text).toContain("رقم الطلب,الزبون");
        expect(text).toContain(",-25000,");
        expect(text).not.toContain("'-25000");
    });
});
