// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";
import type { Order } from "@/lib/supabase";
import { translations, type Locale } from "./i18n";
import { reportStatusLabel, type ReportTranslate } from "./order-report-text";
import { breakAfterHyphens, buildPdfReport, pdfMoney, startsRightToLeft, type ReportFonts } from "./pdf-report-generator";

/**
 * The orders page's PDF report, in the app's language (new-merchant test,
 * 29 Nov 2026). It printed with Helvetica, which has no Arabic: every
 * customer name, item and governorate came out as broken symbols, and every
 * label was English.
 */

const fontsDir = path.join(__dirname, "../public/fonts/noto-sans-arabic");
const fonts: ReportFonts = {
    regular: readFileSync(path.join(fontsDir, "NotoSansArabic-Regular.ttf"), "latin1"),
    bold: readFileSync(path.join(fontsDir, "NotoSansArabic-Bold.ttf"), "latin1"),
};

const translator = (locale: Locale): ReportTranslate => (key, vars) =>
    Object.entries(vars ?? {}).reduce(
        (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
        translations[locale][key] ?? key,
    );

function order(partial: Partial<Order>): Order {
    return {
        id: "00000000-0000-4000-8000-000000000001",
        created_at: "2026-11-29T22:30:00.000Z",
        order_id: "1261129001",
        customer_name: "زينب علي (أم حسين)",
        phone: "07701234567",
        city: "ذي قار",
        items: [{ name: "حقيبة يد", quantity: 2, price: 17500 }],
        price: 35000,
        delivery_fee: 5000,
        status: "delivered",
        payment_status: "cod",
        is_return: false,
        ...partial,
    } as Order;
}

const orders = [
    order({}),
    order({ id: "00000000-0000-4000-8000-000000000002", order_id: "1261129002", customer_name: "John Smith", status: "rejected", city: "", governorate_code: "BGD" }),
    order({ id: "00000000-0000-4000-8000-000000000003", order_id: "RTN-1261129001", is_return: true, price: -30000, status: "refund_delivered" }),
];

const build = (locale: Locale, reportType: "order_list" | "summary" = "order_list", list: Order[] = orders) =>
    buildPdfReport({
        title: translator(locale)("orders.export.file.title.month"),
        dateRange: { from: "2026-11-01", to: "2026-11-30" },
        reportType,
        orders: list,
        t: translator(locale),
        locale,
    }, fonts);

describe("a line runs in the direction of its first letter", () => {
    it("Arabic right to left, English left to right, either way in either report", () => {
        for (const pageRtl of [true, false]) {
            expect(startsRightToLeft("تم التوصيل", pageRtl)).toBe(true);
            expect(startsRightToLeft("#1261129001 من بيت الحقائب", pageRtl)).toBe(true);
            expect(startsRightToLeft("John Smith (VIP)", pageRtl)).toBe(false);
            expect(startsRightToLeft("IQD 40,000", pageRtl)).toBe(false);
            // jsPDF shapes Arabic into presentation forms before the direction is read.
            expect(startsRightToLeft("ﻣﻦ", pageRtl)).toBe(true);
        }
    });

    it("a line without letters takes the report's direction", () => {
        expect(startsRightToLeft("40,000", true)).toBe(true);
        expect(startsRightToLeft("12.5%", false)).toBe(false);
        expect(startsRightToLeft("١٢٠", false)).toBe(false);
    });
});

describe("amounts in the PDF", () => {
    it("write «د.ع» after the number in Arabic and IQD before it in English", () => {
        expect(pdfMoney(40000, "ar")).toBe("40,000 د.ع");
        expect(pdfMoney(1250000.4, "ar")).toBe("1,250,000 د.ع");
        expect(pdfMoney(40000, "en")).toMatch(/^IQD\s40,000$/);
    });

    it("draw a refund's minus on the left of its digits in a right-to-left line", () => {
        // No bidi isolates in jsPDF: written after the digits, drawn on their left.
        expect(pdfMoney(-25000, "ar")).toBe("25,000− د.ع");
    });
});

describe("a long order number breaks after a hyphen", () => {
    // One unit per character, so a width is a character count.
    const chars = (text: string) => text.length;

    it("keeps a number that fits on one line", () => {
        expect(breakAfterHyphens("RTN-1261129001", 14, chars)).toBe("RTN-1261129001");
        expect(breakAfterHyphens("1261129001", 10, chars)).toBe("1261129001");
    });

    it("puts as many parts on a line as fit, each line ending at a hyphen", () => {
        expect(breakAfterHyphens("LF-1234567890-ABCDEFGH", 15, chars)).toBe("LF-1234567890-\nABCDEFGH");
        expect(breakAfterHyphens("ABCDE-FGHIJK-12345678", 13, chars)).toBe("ABCDE-FGHIJK-\n12345678");
        expect(breakAfterHyphens("ABCDE-FGHIJK-12345678", 12, chars)).toBe("ABCDE-\nFGHIJK-\n12345678");
    });

    it("leaves a part too wide on its own for the table to break, and never adds an empty line", () => {
        expect(breakAfterHyphens("12345678901234567890", 10, chars)).toBe("12345678901234567890");
        expect(breakAfterHyphens("AB-12345678901234", 10, chars)).toBe("AB-\n12345678901234");
        expect(breakAfterHyphens("ABCDEFGH-", 5, chars)).toBe("ABCDEFGH-");
        expect(breakAfterHyphens("ABC--DEF", 4, chars)).toBe("ABC-\n-DEF");
    });
});

/** jsPDF's own joining of Arabic letters, which the report runs before it measures a cell. */
const shaper = new jsPDF();
const joined = (text: string) => shaper.processArabic(text);

/**
 * Every line a report draws, with its letters joined: jsPDF runs its global
 * text handlers before a document's own, so this one reads each line before
 * the report sets its direction.
 */
async function drawnLines(locale: Locale, list: Order[] = orders): Promise<string[]> {
    const lines: string[] = [];
    const listener: [string, (event: { text: string | string[] }) => void] = [
        "preProcessText",
        (event) => lines.push(...[event.text].flat().map(joined)),
    ];
    jsPDF.API.events.push(listener);
    try {
        await build(locale, "order_list", list);
    } finally {
        jsPDF.API.events.splice(jsPDF.API.events.indexOf(listener), 1);
    }
    return lines;
}

describe("PDF report", () => {
    beforeEach(() => {
        // The day an order is printed with depends on whether it is this year's.
        vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-30T09:00:00Z") });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it.each<Locale>(["ar", "en"])("builds in %s with every line set in the embedded Arabic-capable font", async (locale) => {
        const doc = await build(locale);
        // Cover, summary, order list, governorates.
        expect(doc.getNumberOfPages()).toBe(4);
        const file = doc.output();
        // Both weights travel inside the file...
        expect(file.match(/\/FontFile2 /g)).toHaveLength(2);
        // ...and no text is set in another font, such as Helvetica, which has no Arabic.
        const embedded = (["normal", "bold"] as const).map((style) => {
            doc.setFont("NotoSansArabic", style);
            return `/${doc.getFont().id}`;
        });
        const used = new Set(Array.from(file.matchAll(/(\/F\d+) [\d.]+ Tf/g), (match) => match[1]));
        expect([...used].sort()).toEqual(embedded.sort());
    });

    it("a summary report has no order list", async () => {
        expect((await build("ar", "summary")).getNumberOfPages()).toBe(3);
    });

    it.each<Locale>(["ar", "en"])("prints order numbers whole in %s, wrapping long text instead of cutting it", async (locale) => {
        const lines = await drawnLines(locale);
        expect(lines).toEqual(expect.arrayContaining(["1261129001", "RTN-1261129001"]));
        expect(lines.filter((line) => line.endsWith("..."))).toEqual([]);
    });

    it.each<Locale>(["ar", "en"])("breaks a long order number after a hyphen in %s, never inside a part", async (locale) => {
        // The shape of the longest live order numbers, and the one the review printed cut.
        for (const id of ["LF-1234567890-ABCDEFGH", "ABCDE-FGHIJK-12345678"]) {
            const lines = await drawnLines(locale, [order({ order_id: id })]);
            const pieces = lines.filter((line) => line.length > 1 && id.includes(line));
            expect(pieces.join("")).toBe(id);
            expect(pieces.length).toBeGreaterThan(1);
            for (const piece of pieces.slice(0, -1)) expect(piece.endsWith("-")).toBe(true);
        }
        const lines = await drawnLines(locale, [order({ order_id: "LF-1234567890-ABCDEFGH" })]);
        expect(lines).toEqual(expect.arrayContaining(["LF-1234567890-", "ABCDEFGH"]));
    });

    it("breaks Arabic cells where the joined text fills them: day, status and name each on one line, the phone under the name", async () => {
        const lines = await drawnLines("ar");
        const oneLine = ["30 تشرين الثاني", "تم التوصيل", reportStatusLabel(orders[2], "ar"), "زينب علي (أم حسين)", "07701234567"];
        expect(lines).toEqual(expect.arrayContaining(oneLine.map(joined)));
    });

    it("labels its average the revenue per order, delivery left out like the revenue", async () => {
        const arabic = await drawnLines("ar");
        expect(arabic).toEqual(expect.arrayContaining([joined("الإيراد لكل طلب"), joined(pdfMoney(35000, "ar"))]));
        expect(await drawnLines("en")).toContain("Revenue per order");
    });

    it("keeps each product's count with its name when the products wrap", async () => {
        const items = [
            { name: "حقيبة يد جلد", quantity: 2, price: 17500 },
            { name: "محفظة", quantity: 1, price: 5000 },
            { name: "حزام جلد طبيعي", quantity: 3, price: 7000 },
        ];
        const lines = await drawnLines("ar", [order({ items })]);
        for (const item of items) {
            const product = joined(`${item.name}\u00A0x${item.quantity}`);
            expect(lines.some((line) => line.includes(product))).toBe(true);
        }
        // The three products do not fit one line: the cell did wrap.
        expect(lines.some((line) => line.includes(joined("حقيبة يد جلد")) && line.includes(joined("حزام")))).toBe(false);
    });

    it("joining letters twice changes nothing, so a cell joined to be measured draws as before", () => {
        for (const text of ["الله", "لا إله", "مع المندوب", "تم إرجاع المبلغ", "ئاراس محمد", "John Smith"]) {
            expect(joined(joined(text))).toBe(joined(text));
        }
    });

    it("tells the text engine each line's direction, so Arabic is not drawn letter-reversed", async () => {
        const doc = await build("ar");
        const seen: { text: string; rtl: boolean | undefined }[] = [];
        doc.internal.events.subscribe("preProcessText", (event: { text: string; options?: { isInputRtl?: boolean } }) => {
            seen.push({ text: event.text, rtl: event.options?.isInputRtl });
        });
        doc.text("مرفوض", 100, 100);
        doc.text("John Smith", 100, 110);
        expect(seen.map((line) => line.rtl)).toEqual([true, false]);
    });
});
