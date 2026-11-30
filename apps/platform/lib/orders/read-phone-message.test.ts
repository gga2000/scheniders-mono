import { describe, expect, it } from "vitest";
import { phoneIssue } from "@/lib/order-utils";
import { translations } from "@/lib/i18n";
import { readPhoneMessage } from "./read-phone-message";

/** The key and its blanks, so each case shows which line the merchant reads. */
const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const message = (phone: string) => readPhoneMessage(t, phone, phoneIssue(phone));

describe("readPhoneMessage", () => {
    it("says nothing for an Iraqi mobile or an empty phone", () => {
        expect(message("07701234567")).toBeNull();
        expect(message("+964 770 123 4567")).toBeNull();
        expect(message("")).toBeNull();
    });

    it("counts the digits missing, as in the 29 Nov read that lost a 0", () => {
        expect(message("0770000003")).toBe('orders.create.readPhoneShort {"count":1}');
        expect(message("077012")).toBe('orders.create.readPhoneShort {"count":5}');
    });

    it("counts the digits extra", () => {
        expect(message("077012345678")).toBe('orders.create.readPhoneLong {"count":1}');
        expect(message("07701234567890")).toBe('orders.create.readPhoneLong {"count":3}');
    });

    it("says a number not starting 07 must, and anything else is no Iraqi mobile", () => {
        expect(message("06601234567")).toBe("orders.create.readPhonePrefix");
        expect(message("077+1234567")).toBe("orders.create.readPhoneInvalid");
    });

    it("has every line in both languages, with Arabic forms for one, two and a few", () => {
        for (const key of ["orders.create.readPhoneShort", "orders.create.readPhoneLong"]) {
            expect(translations.en[key]).toContain("{count}");
            expect(translations.en[`${key}.one`]).toBeTruthy();
            for (const form of ["", ".one", ".two", ".few"]) expect(translations.ar[`${key}${form}`]).toBeTruthy();
        }
        for (const key of ["orders.create.readPhonePrefix", "orders.create.readPhoneInvalid", "orders.create.fillPhoneCheck"]) {
            expect(translations.en[key]).toBeTruthy();
            expect(translations.ar[key]).toBeTruthy();
        }
    });
});
