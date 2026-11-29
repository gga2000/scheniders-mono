// @vitest-environment node
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import type { Order } from "@/lib/supabase";
import { translations, type Locale } from "./i18n";
import type { ReportTranslate } from "./order-report-text";
import { buildExcelReport } from "./excel-report-generator";

/**
 * The orders page's Excel report, in the app's language (new-merchant test,
 * 29 Nov 2026): it was English in an Arabic shop, its "Total (IQD)" left the
 * delivery out, and its dates were UTC text.
 */

const translator = (locale: Locale): ReportTranslate => (key, vars) =>
    Object.entries(vars ?? {}).reduce(
        (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
        translations[locale][key] ?? key,
    );

function order(partial: Partial<Order>): Order {
    return {
        id: "00000000-0000-4000-8000-000000000001",
        // 01:30 on 30 November in Baghdad.
        created_at: "2026-11-29T22:30:00.000Z",
        order_id: "1261129001",
        customer_name: "زينب علي",
        phone: "07701234567",
        city: "ذي قار",
        items: [{ name: "حقيبة يد", quantity: 2, price: 17500 }],
        price: 35000,
        delivery_fee: 5000,
        status: "delivered",
        payment_status: "cod",
        source: "whatsapp",
        is_return: false,
        ...partial,
    } as Order;
}

const orders = [
    order({}),
    order({
        id: "00000000-0000-4000-8000-000000000002",
        order_id: "1261129002",
        customer_name: "Ali",
        city: "",
        governorate_code: "NAS",
        status: "rejected",
        payment_status: "pending",
        source: "storefront",
    }),
    // A refund the courier is collecting: −30,000 back, a 5,000 pickup fee kept.
    order({
        id: "00000000-0000-4000-8000-000000000003",
        order_id: "RTN-1261129001",
        is_return: true,
        price: -30000,
        delivery_fee: 5000,
        status: "in_transit",
        city: "بغداد",
    }),
];

async function build(locale: Locale, reportType: "order_list" | "summary" = "order_list", list: Order[] = orders) {
    return buildExcelReport({
        title: translator(locale)("orders.export.file.title.month"),
        dateRange: { from: "2026-11-01", to: "2026-11-30" },
        reportType,
        orders: list,
        t: translator(locale),
        locale,
    });
}

const row = (sheet: ExcelJS.Worksheet, n: number) =>
    (sheet.getRow(n).values as ExcelJS.CellValue[]).slice(1);

describe("Excel report in Arabic", () => {
    it("names its sheets in Arabic and opens every sheet right to left", async () => {
        const workbook = await build("ar");
        expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["الملخص", "الطلبات", "المحافظات", "المالية"]);
        for (const sheet of workbook.worksheets) expect(sheet.views[0]?.rightToLeft).toBe(true);
    });

    it("lists orders under Arabic headers with the app's status, payment and source names", async () => {
        const sheet = (await build("ar")).getWorksheet("الطلبات");
        if (!sheet) throw new Error("no orders sheet");
        expect(row(sheet, 1)).toEqual([
            "رقم الطلب", "الزبون", "الهاتف", "المحافظة", "المنتجات", "التوصيل (د.ع)",
            "المجموع مع التوصيل (د.ع)", "الحالة", "الدفع", "المصدر", "التاريخ",
        ]);
        const first = row(sheet, 2);
        expect(first.slice(0, 5)).toEqual(["1261129001", "زينب علي", "07701234567", "ذي قار", "حقيبة يد x2"]);
        expect(first.slice(7, 10)).toEqual(["تم التوصيل", "الدفع عند الاستلام", "واتساب"]);
        // The second order stored only its governorate code.
        expect(row(sheet, 3)[3]).toBe("ذي قار");
        expect(row(sheet, 3)[7]).toBe("مرفوض");
        expect(row(sheet, 4)[7]).toBe("مع المندوب");
    });

    it("totals what the customer pays, delivery included, as numbers a sheet can add up", async () => {
        const sheet = (await build("ar")).getWorksheet("الطلبات");
        if (!sheet) throw new Error("no orders sheet");
        expect(sheet.getCell("F2").value).toBe(5000);
        expect(sheet.getCell("G2").value).toBe(40000);
        expect(sheet.getCell("G2").numFmt).toBe("#,##0");
        // The refund lists the cash handed back.
        expect(sheet.getCell("G4").value).toBe(-25000);
        // The totals row follows the sheet's filter, and reads «المجموع (3)».
        expect(sheet.getCell("A5").value).toEqual({ formula: "SUBTOTAL(103,A2:A4)", result: 3 });
        expect(sheet.getCell("A5").numFmt).toBe('"المجموع ("0")"');
        expect(sheet.getCell("G5").value).toEqual({ formula: "SUBTOTAL(109,G2:G4)", result: 40000 + 40000 - 25000 });
    });

    it("fits the order number column to the longest order number", async () => {
        const long = (await build("ar", "order_list", [order({ order_id: "ABCDE-FGHIJK-12345678" })])).getWorksheet("الطلبات");
        const short = (await build("ar", "order_list", [order({ order_id: "1261129001" })])).getWorksheet("الطلبات");
        if (!long || !short) throw new Error("no orders sheet");
        expect(long.getCell("A2").value).toBe("ABCDE-FGHIJK-12345678");
        expect(long.getColumn(1).width).toBe(23);
        expect(short.getColumn(1).width).toBe(14);
    });

    it("dates an order on the Baghdad clock, as a real date", async () => {
        const sheet = (await build("ar")).getWorksheet("الطلبات");
        if (!sheet) throw new Error("no orders sheet");
        const date = sheet.getCell("K2");
        expect(date.value).toEqual(new Date("2026-11-30T01:30:00.000Z"));
        expect(date.numFmt).toBe("dd/mm/yyyy hh:mm");
    });

    it("counts statuses and governorates in Arabic, a code and a name as one governorate", async () => {
        const workbook = await build("ar");
        const summary = workbook.getWorksheet("الملخص");
        const places = workbook.getWorksheet("المحافظات");
        if (!summary || !places) throw new Error("missing sheet");
        expect(summary.getCell("A2").value).toBe("التقرير الشهري — 1–30 تشرين الثاني 2026");
        expect(summary.getCell("A11").value).toBe("الحالة");
        const statuses = [12, 13, 14].map((n) => summary.getCell(`A${n}`).value);
        expect(statuses).toEqual(expect.arrayContaining(["تم التوصيل", "مرفوض", "مع المندوب"]));
        expect(row(places, 2).slice(0, 2)).toEqual(["ذي قار", 2]);
        expect(row(places, 3).slice(0, 2)).toEqual(["بغداد", 1]);
    });

    it("colors a governorate's delivery rate once an order was delivered or refused, a 0% in red", async () => {
        const places = (await build("ar", "summary", [
            order({ status: "rejected" }),
            order({ id: "00000000-0000-4000-8000-000000000002", city: "بغداد", status: "in_transit" }),
        ])).getWorksheet("المحافظات");
        if (!places) throw new Error("no governorates sheet");
        expect(places.getCell("E2").value).toBe(0);
        expect(places.getCell("E2").font.color).toEqual({ argb: "FF991B1B" });
        // Nothing delivered or refused in Baghdad yet: no rate, no color.
        expect(places.getCell("E3").value).toBeNull();
        expect(places.getCell("E3").font.color).toBeUndefined();
    });

    it("calls its average the revenue per order: like the revenue, without the delivery fee", async () => {
        const workbook = await build("ar");
        const summary = workbook.getWorksheet("الملخص");
        const finances = workbook.getWorksheet("المالية");
        if (!summary || !finances) throw new Error("missing sheet");
        expect(summary.getCell("E6").value).toBe("الإيراد لكل طلب");
        // One delivered order of 35,000 with 5,000 delivery: 35,000 earned, not the 40,000 its card totals.
        expect(summary.getCell("E7").value).toBe(35000);
        expect(finances.getColumn(1).values).toContain("الإيراد لكل طلب");
    });

    it("names a failed refund as a refund, and never counts it as a refused parcel", async () => {
        const workbook = await build("ar", "summary", [
            order({}),
            order({ id: "00000000-0000-4000-8000-000000000002", order_id: "RTN-1", is_return: true, price: -30000, status: "rejected", city: "ذي قار" }),
        ]);
        const summary = workbook.getWorksheet("الملخص");
        const places = workbook.getWorksheet("المحافظات");
        const finances = workbook.getWorksheet("المالية");
        if (!summary || !places || !finances) throw new Error("missing sheet");
        expect([12, 13].map((n) => row(summary, n).slice(0, 2))).toEqual([["تم التوصيل", 1], ["فشل الاسترجاع", 1]]);
        // Delivery and rejection rates: one delivered sale, no refused one.
        expect(row(summary, 7).slice(2, 4)).toEqual([1, 0]);
        // Governorate: 2 orders, 1 delivered, 0 refused, 100%, 35,000 earned.
        expect(row(places, 2)).toEqual(["ذي قار", 2, 1, 0, 1, 35000]);
        const financeValue = (label: string) =>
            finances.getColumn(1).values.indexOf(label);
        expect(finances.getCell(financeValue("مرفوض"), 2).value).toBe(0);
        expect(finances.getCell(financeValue("تم التوصيل"), 2).value).toBe(1);
    });

    it("keeps the right-to-left view when the file is written and read back", async () => {
        const buffer = await (await build("ar")).xlsx.writeBuffer();
        const reread = new ExcelJS.Workbook();
        await reread.xlsx.load(buffer);
        expect(reread.worksheets.map((sheet) => sheet.views[0]?.rightToLeft)).toEqual([true, true, true, true]);
    });
});

describe("Excel report in English", () => {
    it("stays English and left to right, governorates named in English", async () => {
        const workbook = await build("en");
        expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["Summary", "Orders", "Governorates", "Finances"]);
        for (const sheet of workbook.worksheets) expect(sheet.views[0]?.rightToLeft).toBe(false);
        const sheet = workbook.getWorksheet("Orders");
        if (!sheet) throw new Error("no orders sheet");
        expect(sheet.getCell("G1").value).toBe("Total with delivery (IQD)");
        expect(row(sheet, 2).slice(3, 4)).toEqual(["Dhi Qar"]);
        expect(row(sheet, 2).slice(7, 10)).toEqual(["Delivered", "Cash on Delivery", "WhatsApp"]);
        expect(sheet.getCell("A5").numFmt).toBe('"Total ("0")"');
        expect(workbook.getWorksheet("Summary")?.getCell("E6").value).toBe("Revenue per order");
    });

    it("a summary report has no order sheet", async () => {
        const workbook = await build("en", "summary");
        expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["Summary", "Governorates", "Finances"]);
    });
});
