import { describe, expect, it } from "vitest";
import { hidePhones, PhoneMarks } from "./phones";
import { periodBefore, periodInstants } from "./period";
import { costMicroUsd } from "./model";

describe("customers' phones", () => {
    it.each(["07701234567", "+964 770 123 4567", "009647701234567", "7701234567", "٠٧٧٠١٢٣٤٥٦٧", "0770-123-4567"])("hides %s", (phone) => {
        expect(hidePhones(`احمد ${phone} بغداد`)).toBe("احمد [phone hidden] بغداد");
    });

    it("leaves order numbers and prices alone", () => {
        expect(hidePhones("طلب 4261207005 بسعر 25000 و 1770123456789")).toBe("طلب 4261207005 بسعر 25000 و 1770123456789");
    });

    it("gives one number one mark, and only our server can turn it back", () => {
        const marks = new PhoneMarks();
        expect(marks.swap("وين طلب 07701234567 و 07801234567")).toBe("وين طلب [phone-1] و [phone-2]");
        expect(marks.swap("07701234567")).toBe("[phone-1]");
        expect(marks.resolve("[phone-2]")).toBe("07801234567");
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
