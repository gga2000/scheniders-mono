import { describe, expect, it } from "vitest";
import { WIN_BACK_STOP_LINE, arabicMonths, greetingName, monthsSince, readyWinBackText, winBackMessage } from "./win-back-message";

const now = new Date("2026-12-24T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
const shop = { name: "متجر النخيل", businessTypes: ["perfume"], wording: null };
const customer = { name: "أحمد كريم", boughtAt: ago(125), productName: "عطر العود" };

describe("the message to a quiet customer", () => {
    it("names the customer, the shop, the product and the time", () => {
        expect(winBackMessage(customer, shop, now)).toBe(
            `هلا أحمد، وياك متجر النخيل. آخر مرة أخذت عطر العود قبل 4\u00a0أشهر، وإذا قرب يخلص فهو متوفر عندنا هسه. ندزلك واحد؟\n\n${WIN_BACK_STOP_LINE}`,
        );
    });

    it("says it may be running out only where the goods are used up", () => {
        expect(readyWinBackText(["perfume", "beauty"])).toContain("يخلص");
        expect(readyWinBackText(["perfume", "clothing"])).not.toContain("يخلص");
        expect(readyWinBackText([])).not.toContain("يخلص");
    });

    it("names no product the shop cannot sell, in the shop's own wording too", () => {
        for (const wording of [null, "هلا {الاسم}، شلون {المنتج}؟"]) {
            const text = winBackMessage({ ...customer, productName: null }, { ...shop, wording }, now);
            expect(text).toContain("صار 4\u00a0أشهر من آخر طلب إلك");
            expect(text).not.toMatch(/[{}]/);
        }
    });

    it("keeps the way to stop under the shop's own wording", () => {
        const text = winBackMessage(customer, { ...shop, wording: "هلا {الاسم}، اشتقنالك" }, now);
        expect(text).toBe(`هلا أحمد، اشتقنالك\n\n${WIN_BACK_STOP_LINE}`);
    });

    it("greets without a name when there is none, and fills a value once", () => {
        expect(winBackMessage({ ...customer, name: "07701234567" }, shop, now)).toMatch(/^هلا، وياك/);
        // A product called «{المدة}» or with a dollar sign is text, not a slot.
        expect(winBackMessage({ ...customer, productName: "$& {المدة}" }, shop, now)).toContain("أخذت $& {المدة} قبل");
    });

    it.each([
        ["أبو علي حسن", "أبو علي"],
        ["عبد الله محمد", "عبد الله"],
        ["زينب", "زينب"],
        ["م", ""],
        ["", ""],
        [null, ""],
    ])("greets %s by %s", (full, first) => expect(greetingName(full)).toBe(first));

    it.each([[1, "شهر"], [2, "شهرين"], [3, "3\u00a0أشهر"], [10, "10\u00a0أشهر"], [11, "11\u00a0شهر"], [12, "سنة"], [23, "سنة"], [24, "سنتين"], [40, "3\u00a0سنوات"]])(
        "says %i months as «%s»",
        (months, words) => expect(arabicMonths(months)).toBe(words),
    );

    it("counts whole months", () => {
        expect(monthsSince(ago(61), now)).toBe(2);
        expect(monthsSince(ago(89), now)).toBe(2);
        expect(monthsSince(ago(90), now)).toBe(3);
    });
});
