import { describe, expect, it, vi } from "vitest";
import { copyOrderToClipboard, formatCount, formatIQD, formatIQDChange, formatIQDText, formatShare, formatSigned, generateWhatsAppLink, parseWholeNumber, setMoneyLanguage } from "./utils";

describe("parseWholeNumber", () => {
    it("reads Latin, Arabic-Indic and Persian digits", () => {
        expect(parseWholeNumber("120")).toBe(120);
        expect(parseWholeNumber("١٢٠")).toBe(120);
        expect(parseWholeNumber("۱۲۰")).toBe(120);
    });

    it("ignores spaces and thousands separators", () => {
        expect(parseWholeNumber(" 25,000 ")).toBe(25000);
        expect(parseWholeNumber("٢٥٬٠٠٠")).toBe(25000);
    });

    it("rejects fractions, letters and empty input", () => {
        expect(parseWholeNumber("12.5")).toBeNull();
        expect(parseWholeNumber("12a")).toBeNull();
        expect(parseWholeNumber("")).toBeNull();
    });

    it("accepts a minus only when allowed", () => {
        expect(parseWholeNumber("-3")).toBeNull();
        expect(parseWholeNumber("-3", { allowNegative: true })).toBe(-3);
        expect(parseWholeNumber("−٣", { allowNegative: true })).toBe(-3);
    });
});

describe("formatCount and formatSigned", () => {
    it("write every count and change the same way: separators, a true minus, the sign on rises too", () => {
        expect(formatCount(5431)).toBe("5,431");
        expect(formatSigned(-96, "%")).toBe("\u221296%");
        expect(formatSigned(12)).toBe("+12");
        expect(formatSigned(-5944924)).toBe("\u22125,944,924");
        expect(formatSigned(2.5)).toBe("+2.5");
        expect(formatSigned(0, "%")).toBe("0%");
    });
});

describe("formatShare", () => {
    it("prints one decimal, none when whole, as the governorate card and map agree", () => {
        expect(formatShare(1, 3)).toBe("33.3%");
        expect(formatShare(1, 2)).toBe("50%");
        expect(formatShare(0, 0)).toBe("0%");
        expect(formatShare(2, 3)).toBe("66.7%");
    });
});

describe("formatIQD", () => {
    it("writes money in the page's language: «د.ع» after the number in Arabic, IQD before it in English", () => {
        setMoneyLanguage("ar");
        // A right-to-left isolate, so the number reads first inside the LTR app.
        expect(formatIQD(1250000)).toBe("\u20671,250,000 د.ع\u2069");
        // A signed number is its own left-to-right run, so the sign stays on its left.
        expect(formatIQD(-5000)).toBe("\u2067\u2066\u22125,000\u2069 د.ع\u2069");
        expect(formatIQDChange(5000)).toBe("\u2067\u2066+5,000\u2069 د.ع\u2069");
        expect(formatIQDText(-5000)).toBe("\u22125,000 د.ع");
        setMoneyLanguage("en");
        expect(formatIQDChange(5000)).toMatch(/^\+IQD\s5,000$/);
        expect(formatIQD(1250000)).toMatch(/^IQD\s1,250,000$/);
        setMoneyLanguage("ar");
    });

    it("keeps English for print and export paths that ask for it", () => {
        setMoneyLanguage("ar");
        expect(formatIQD(27000, "en")).toMatch(/^IQD\s27,000$/);
    });
});

describe("copyOrderToClipboard", () => {
    async function copied(order: Parameters<typeof copyOrderToClipboard>[0]): Promise<string> {
        const writeText = vi.fn<(text: string) => Promise<void>>(async () => {});
        vi.stubGlobal("navigator", { clipboard: { writeText } });
        try {
            expect(await copyOrderToClipboard(order)).toBe(true);
            return String(writeText.mock.calls[0]?.[0] ?? "");
        } finally {
            vi.unstubAllGlobals();
        }
    }
    const order = { order_id: "1261129001", customer_name: "Test", phone: "07700000000", items: [], price: 35000 };

    it("totals what the courier collects, delivery included, and names the delivery", async () => {
        const text = await copied({ ...order, delivery_fee: 5000 });
        expect(text).toContain("المجموع: 40,000 د.ع (شامل التوصيل 5,000 د.ع)");
    });

    it("totals the items alone when the order carries no delivery fee", async () => {
        const text = await copied({ ...order, delivery_fee: 0 });
        expect(text).toContain("المجموع: 35,000 د.ع\n");
        expect(text).not.toContain("التوصيل");
    });
});

describe("generateWhatsAppLink", () => {
    it.each(["+9647701234567", "9647701234567", "009647701234567", "07701234567", "7701234567", "0770 123 4567", "٠٧٧٠١٢٣٤٥٦٧"])(
        "opens the same chat for %s",
        (stored) => expect(generateWhatsAppLink(stored)).toBe("https://wa.me/9647701234567"),
    );

    it("puts Iraq's code in front of the number and carries the message", () => {
        expect(generateWhatsAppLink("0770 123 4567", "هلا")).toBe(`https://wa.me/9647701234567?text=${encodeURIComponent("هلا")}`);
    });

    it("lets WhatsApp ask who to send to when there is no number", () => {
        expect(generateWhatsAppLink("", "hi")).toBe("https://wa.me/?text=hi");
        expect(generateWhatsAppLink(" - ", "hi")).toBe("https://wa.me/?text=hi");
    });
});
