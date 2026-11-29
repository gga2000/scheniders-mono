import { describe, expect, it } from "vitest";
import { primeMerchantKey } from "./prime-merchant-key";

describe("primeMerchantKey", () => {
    it.each([
        ["07701234567", "07701234567"],
        ["+964 770 123 4567", "07701234567"],
        ["9647701234567", "07701234567"],
        ["009647701234567", "07701234567"],
        ["7701234567", "07701234567"],
        [" AA10002000 ", "aa10002000"],
    ])("%s → %s (the same as the database's prime_merchant_key)", (login, key) => {
        expect(primeMerchantKey(login)).toBe(key);
    });
});
