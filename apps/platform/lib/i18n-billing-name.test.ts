import { describe, expect, it } from "vitest";
import { translations } from "./i18n";
import { QUICK_ANSWERS } from "./support/quick-answers";
import { BILLING_SETTINGS_PATH } from "./billing/lock-routes";

/**
 * The billing page has one name (Fermi C13): «الباقة والمحفظة», "Plan &
 * wallet", in the settings menu, on the page, on every button, lock screen and
 * message that sends the merchant there, and in support's answers. It had
 * three («الاشتراك والمحفظة», «الفوترة والمحفظة», «صفحة الفوترة»). Meta's own
 * billing page, in the ads tips, keeps its own name and says whose it is.
 */
const NAME = { ar: "الباقة والمحفظة", en: "Plan & wallet" } as const;

const OLD_NAMES = {
    ar: [/الاشتراك والمحفظة/, /الفوترة والمحفظة/, /صفحة الفوترة(?! مال Meta)/, /فتح الفوترة/, /إعدادات الفوترة/, /من الفوترة/, /الإعدادات، الفواتير/],
    en: [/billing & wallet/i, /subscription & wallet/i, /(?<!Meta's )billing page/i, /open billing/i, /billing settings/i],
} as const;

const SENDS_THERE = [
    "billing.loading",
    "billing.viewPlans",
    "billing.goToBilling",
    "billing.lock.askOwner",
    "shops.branchLimit",
    "shops.branchLimit.open",
    "shops.branchLimit.starter",
];

describe("The billing page has one name", () => {
    for (const lang of ["ar", "en"] as const) {
        const d = translations[lang];

        it(`${lang}: the settings menu and the page title say «${NAME[lang]}»`, () => {
            expect(d["settings.nav.subscription"]).toBe(NAME[lang]);
            expect(d["billing.page.title"]).toBe(NAME[lang]);
        });

        it(`${lang}: what sends the merchant there names it the same`, () => {
            for (const key of SENDS_THERE) expect(d[key], key).toContain(NAME[lang]);
        });

        it(`${lang}: no string uses one of its old names`, () => {
            const offenders = Object.entries(d)
                .filter(([, text]) => OLD_NAMES[lang].some((old) => old.test(text)))
                .map(([key]) => key);
            expect(offenders).toEqual([]);
        });
    }

    it("support's quick answers send the merchant there by that name", () => {
        const answers = QUICK_ANSWERS.filter((a) => a.href === BILLING_SETTINGS_PATH);
        expect(answers.length).toBeGreaterThan(0);
        for (const a of answers) {
            expect(a.answer.ar, a.id).toContain(NAME.ar);
            expect(a.answer.en, a.id).toContain(NAME.en);
        }
    });
});
