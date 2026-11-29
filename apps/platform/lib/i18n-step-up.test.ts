import { describe, expect, it } from "vitest";
import { stepUpTranslations } from "./i18n-step-up";

const en = stepUpTranslations("en");
const ar = stepUpTranslations("ar");

describe("step-up strings", () => {
    it("has every line in both languages", () => {
        expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    });

    it("says «كلمة المرور» in Arabic, like the new-password page and the rest of the app", () => {
        const old = Object.entries(ar).filter(([, text]) => text.includes("كلمة السر") || text.includes("كلمة سر"));
        expect(old).toEqual([]);
        expect(ar["stepup.password"]).toContain("كلمة المرور");
    });

    it("words the email link as a reset that signs the other devices out and turns fingerprint sign-in off", () => {
        expect(en["stepup.forgot"]).toMatch(/reset/i);
        expect(en["stepup.resetNote"]).toMatch(/signs your other devices out/);
        expect(en["stepup.resetNote"]).toMatch(/fingerprint sign-in/);
        expect(en["stepup.noProof"]).toMatch(/signs your other devices out/);
        expect(ar["stepup.resetNote"]).toContain("يطلّع أجهزتك الثانية");
        expect(ar["stepup.resetNote"]).toContain("البصمة");
    });
});
