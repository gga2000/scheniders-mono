import { describe, expect, it } from "vitest";
import { errorText } from "./error-text";

const t = (key: string) => key;

describe("errorText", () => {
    it("leaves an Arabic message and an English screen alone", () => {
        expect(errorText("ما كدرنا نحفظ", "ar", t)).toBe("ما كدرنا نحفظ");
        expect(errorText("Failed to fetch", "en", t)).toBe("Failed to fetch");
    });

    it.each([
        ["TypeError: Failed to fetch", "common.loadFailedOfflineHint"],
        ["Unauthorized", "errorText.session"],
        ["Admins only", "errorText.notAllowed"],
        ['new row violates row-level security policy for table "orders"', "errorText.notAllowed"],
        ['duplicate key value violates unique constraint "tags_name_key"', "errorText.duplicate"],
        ["This store address is taken.", "errorText.addressTaken"],
        ["User already registered", "errorText.emailTaken"],
        ["canceling statement due to statement timeout", "errorText.timeout"],
        ["This message was just sent to the customer. Check the order", "errorText.justSent"],
        ["The confirmation is already being sent. Wait a minute and check the order", "errorText.justSent"],
        ["This order has no price left to discount", "errorText.noPriceToDiscount"],
        ["Order not found", "errorText.notFound"],
        ["Invalid body", "errorText.invalid"],
    ])("says %s in the app's words", (raw, key) => {
        expect(errorText(raw, "ar", t)).toBe(key);
    });

    it("answers unknown machine text with the general sentence", () => {
        expect(errorText("Unexpected settle result received", "ar", t)).toBe("common.loadFailedHint");
        expect(errorText("seat_limit", "ar", t)).toBe("common.loadFailedHint");
    });

    it("keeps a short Latin name, such as a product's", () => {
        expect(errorText("Envoy Blue", "ar", t)).toBe("Envoy Blue");
        expect(errorText("#4261107005", "ar", t)).toBe("#4261107005");
    });
});
