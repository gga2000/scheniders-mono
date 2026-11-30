import { describe, expect, it } from "vitest";
import type { Order } from "@/types/order";
import { translations, type Locale } from "./i18n";
import {
    baghdadWallClock,
    orderPlace,
    reportFileName,
    reportItemsText,
    reportMadeAt,
    reportOrderDay,
    reportPaymentLabel,
    reportPeriodLabel,
    reportPlaceLabel,
    reportSourceLabel,
    reportStatusCounts,
    reportStatusLabel,
    type ReportTranslate,
} from "./order-report-text";

const translator = (locale: Locale): ReportTranslate => (key, vars) =>
    Object.entries(vars ?? {}).reduce(
        (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
        translations[locale][key] ?? key,
    );
const ar = { t: translator("ar"), locale: "ar" as const };
const en = { t: translator("en"), locale: "en" as const };

describe("report files name things as the app does", () => {
    it("status: the app's status names, a refund's in its own words", () => {
        expect(reportStatusLabel({ status: "delivered", is_return: false }, "ar")).toBe("تم التوصيل");
        expect(reportStatusLabel({ status: "no_response", is_return: false }, "en")).toBe("No response");
        expect(reportStatusLabel({ status: "in_transit", is_return: true }, "ar")).toBe("مع المندوب");
    });

    it("counts statuses by the name a row shows, most first", () => {
        const counts = reportStatusCounts([
            { status: "delivered", is_return: false },
            { status: "delivered", is_return: false },
            { status: "rejected", is_return: true },
            { status: "refund_failed", is_return: true },
            { status: "rejected", is_return: false },
        ], "ar");
        expect(counts.map((line) => [line.label, line.count])).toEqual([
            ["تم التوصيل", 2],
            ["فشل الاسترجاع", 2],
            ["مرفوض", 1],
        ]);
    });

    it("payment: the payment filter's names; no state reads as pending", () => {
        expect(reportPaymentLabel("cod", ar.t)).toBe("الدفع عند الاستلام");
        expect(reportPaymentLabel("prepaid", en.t)).toBe("Prepaid (Digital)");
        expect(reportPaymentLabel(null, ar.t)).toBe(translations.ar["orders.filter.paymentPending"]);
        expect(reportPaymentLabel("barter", en.t)).toBe("barter");
    });

    it("source: Reports' names, the raw value when there is none, nothing when unknown", () => {
        expect(reportSourceLabel("whatsapp", ar.t)).toBe("واتساب");
        expect(reportSourceLabel("storefront", en.t)).toBe("Store");
        expect(reportSourceLabel("fax", en.t)).toBe("fax");
        expect(reportSourceLabel(null, en.t)).toBe("");
    });

    it("governorate: one place whether stored as a name or a code, named in the reader's language", () => {
        expect(orderPlace({ city: "بغداد", governorate_code: undefined })).toBe("بغداد");
        expect(orderPlace({ city: "", governorate_code: "BGD" })).toBe("بغداد");
        expect(orderPlace({ city: " Basra ", governorate_code: undefined })).toBe("البصرة");
        // A city the list does not know gives way to the order's governorate code.
        expect(orderPlace({ city: "الكرادة", governorate_code: "BGD" })).toBe("بغداد");
        expect(orderPlace({ city: "الكرادة", governorate_code: undefined })).toBe("الكرادة");
        expect(orderPlace({ city: "", governorate_code: undefined })).toBe("");
        expect(reportPlaceLabel("ذي قار", en)).toBe("Dhi Qar");
        expect(reportPlaceLabel("ذي قار", ar)).toBe("ذي قار");
        expect(reportPlaceLabel("", ar)).toBe("بدون محافظة");
        expect(reportPlaceLabel("", en)).toBe("No governorate");
    });

    it("items: one line per product, with the language's comma", () => {
        const items = [
            { name: "حقيبة", quantity: 1, price: 10000 },
            { name: "حقيبة", quantity: 1, price: 10000 },
            { name: "محفظة", quantity: 1, price: 5000 },
        ] as Order["items"];
        expect(reportItemsText({ items }, "ar")).toBe("حقيبة x2، محفظة x1");
        expect(reportItemsText({ items }, "en")).toBe("حقيبة x2, محفظة x1");
        // A printed cell keeps each count on its product's line.
        expect(reportItemsText({ items }, "ar", "\u00A0")).toBe("حقيبة\u00A0x2، محفظة\u00A0x1");
    });
});

describe("report dates are Baghdad's, in the reader's language", () => {
    it("period: Iraq's month names in Arabic, day first in English, one date for one day", () => {
        expect(reportPeriodLabel({ from: "2026-11-01", to: "2026-11-29" }, "ar")).toBe("1–29 تشرين الثاني 2026");
        expect(reportPeriodLabel({ from: "2026-11-01", to: "2026-11-29" }, "en")).toMatch(/^1\s?–\s?29 Nov 2026$/);
        expect(reportPeriodLabel({ from: "2026-11-29", to: "2026-11-29" }, "ar")).toBe("29 تشرين الثاني 2026");
        expect(reportPeriodLabel({ from: "", to: "" }, "ar")).toBe("");
    });

    it("an order at 01:30 on the 30th in Baghdad is the 30th, not UTC's 29th", () => {
        const lateEvening = "2026-11-29T22:30:00.000Z";
        expect(reportOrderDay(lateEvening, "ar", Date.parse("2026-12-01T09:00:00Z"))).toBe("30 تشرين الثاني");
        expect(reportOrderDay(lateEvening, "en", Date.parse("2027-01-05T09:00:00Z"))).toBe("30 Nov 2026");
        expect(baghdadWallClock(lateEvening)?.toISOString()).toBe("2026-11-30T01:30:00.000Z");
        expect(baghdadWallClock("not a date")).toBeNull();
    });

    it("the report's own date: Baghdad clock, 12-hour with the language's am/pm", () => {
        const at = Date.parse("2026-11-29T20:30:00Z");
        expect(reportMadeAt("ar", at)).toBe("29 تشرين الثاني 2026، 11:30 م");
        expect(reportMadeAt("en", at)).toMatch(/^29 Nov 2026, 11:30\s?pm$/);
        expect(reportFileName("pdf", at)).toBe("Fermi_Report_2026-11-29.pdf");
        expect(reportFileName("xlsx", Date.parse("2026-11-29T21:30:00Z"))).toBe("Fermi_Report_2026-11-30.xlsx");
    });
});
