import { describe, expect, it } from "vitest";
import { hidePhones, PhoneMarks } from "./phones";
import { periodBefore, periodInstants } from "./period";
import { cardNote } from "./card-note";
import { costMicroUsd, replyCostMicroUsd } from "./model";
import type { HelperCard } from "./protocol";

describe("customers' phones", () => {
    it.each(["07701234567", "+964 770 123 4567", "009647701234567", "7701234567", "٠٧٧٠١٢٣٤٥٦٧", "0770-123-4567", "0770.123.4567", "0770(123)4567", "0770/1234567", "0770  123  4567", "0770–123–4567", "0770\u200f1234567", "+964 (0) 770 123 4567", "770 123 4567", "0 7 7 0 1 2 3 4 5 6 7"])("hides %s", (phone) => {
        expect(hidePhones(`احمد ${phone} بغداد`)).toBe("احمد [phone hidden] بغداد");
    });

    it("leaves order numbers and prices alone", () => {
        for (const text of ["طلب 4261207005 بسعر 25000 و 1770123456789", "من 75000 25000", "75,000 - 25,000", "75000-25000", "1,075,000 25,000"]) expect(hidePhones(text)).toBe(text);
    });

    it("gives one number one mark, and only our server can turn it back", () => {
        const marks = new PhoneMarks();
        expect(marks.swap("وين طلب 07701234567 و 07801234567")).toBe("وين طلب [phone-1] و [phone-2]");
        expect(marks.swap("07701234567")).toBe("[phone-1]");
        expect(marks.resolve("توصيل [phone-2] و [phone-1]")).toBe("توصيل 07801234567 و 07701234567");
        expect(marks.resolve("[phone-9]")).toBe("[phone-9]");
        expect(marks.resolve("احمد")).toBe("احمد");
    });
});

describe("the period to compare with", () => {
    it.each([
        ["month so far", "2026-12-01", "2026-12-24", "2026-11-01", "2026-11-24"],
        ["a whole month", "2026-11-01", "2026-11-30", "2026-10-01", "2026-10-31"],
        ["a month longer than the one before", "2026-03-01", "2026-03-30", "2026-02-01", "2026-02-28"],
        ["January", "2027-01-01", "2027-01-05", "2026-12-01", "2026-12-05"],
        ["one day", "2026-12-24", "2026-12-24", "2026-12-23", "2026-12-23"],
        ["a week", "2026-12-19", "2026-12-24", "2026-12-13", "2026-12-18"],
    ])("%s", (_name, from, to, bFrom, bTo) => {
        expect(periodBefore({ from, to })).toEqual({ from: bFrom, to: bTo });
    });

    it("stops the earlier period at the same hour when this one ends today", () => {
        const today = { from: "2026-12-24", to: "2026-12-24" };
        const noon = Date.parse("2026-12-24T12:00:00+03:00");
        const before = periodInstants(periodBefore(today), "2026-12-24", today, noon);
        expect(Date.parse(before.start)).toBe(Date.parse("2026-12-23T00:00:00+03:00"));
        expect(Date.parse(before.end)).toBe(Date.parse("2026-12-23T12:00:00+03:00"));
        const past = { from: "2026-12-22", to: "2026-12-22" };
        expect(Date.parse(periodInstants(past, "2026-12-24", past, noon).end)).toBe(Date.parse("2026-12-23T00:00:00+03:00"));
    });
});

it("prices tokens in millionths of a dollar", () => {
    expect(costMicroUsd({ input: 1_000, output: 300, cacheWrite: 0, cacheRead: 5_000 })).toBe(2_000 + 3_000 + 500);
});

it("prices another model's answer above Sonnet's", () => {
    const tokens = { input: 1_000, output: 0, cacheWrite: 0, cacheRead: 0 };
    expect(replyCostMicroUsd(tokens, "claude-sonnet-5-6")).toBe(2_000);
    expect(replyCostMicroUsd(tokens, "claude-opus-4-8")).toBe(5_000);
});

describe("what became of a card", () => {
    const card = (token: string): HelperCard => ({
        kind: "change", token, expiresAt: 0,
        change: { kind: "price", productId: "p", variantId: null, name: "Envoy", from: 30000, to: 29000, website: null, ownSizes: 0, followedProduct: false },
    });
    it("is told in one short note, and only for change cards", () => {
        expect(cardNote([{ kind: "page", title: { ar: "أ", en: "a" }, href: "/" }], {})).toBeUndefined();
        expect(cardNote([card("a"), card("b")], { a: { step: "done", undo: null } })).toBe(
            "Card (price of Envoy 30000 to 29000): tapped, the change is made. Card (price of Envoy 30000 to 29000): not tapped yet, nothing changed.",
        );
    });
});
