import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { translations } from "./i18n";

/**
 * Every literal t("...") key used on the Settings page must exist in both
 * dictionaries, otherwise Arabic users see the raw key.
 */
const root = join(__dirname, "..");
const files = [
    join(root, "app/settings/page.tsx"),
    ...readdirSync(join(root, "components/settings"))
        .filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))
        .map((f) => join(root, "components/settings", f)),
];

const usedKeys = [
    ...new Set(
        files.flatMap((file) =>
            [...readFileSync(file, "utf8").matchAll(/\bt\("([a-zA-Z0-9_.]+)"/g)].map((m) => m[1]),
        ),
    ),
];

describe("settings strings exist in both languages", async () => {
    // The list, its groups and the search box read their names from the map.
    const { SETTINGS_GROUPS, SETTINGS_SECTIONS, SETTINGS_SEARCH } = await import("./settings-sections");
    const sectionKeys = [
        ...SETTINGS_SECTIONS.map((s) => s.title),
        ...SETTINGS_GROUPS.map((g) => g.title),
        ...SETTINGS_SEARCH.map((e) => e.label),
    ];

    it("finds the keys", () => {
        expect(usedKeys.length).toBeGreaterThan(100);
        expect(sectionKeys.length).toBeGreaterThan(30);
    });
    for (const locale of ["en", "ar"] as const) {
        it(`${locale}: no missing key`, () => {
            const missing = [...usedKeys, ...sectionKeys].filter((key) => !(key in translations[locale]));
            expect(missing).toEqual([]);
        });
    }
});

describe("permission and page names exist in both languages", async () => {
    const { PERMISSIONS, PERMISSION_CATEGORIES } = await import("./permissions");
    const { ROUTE_PERMISSIONS } = await import("./route-permissions");
    const { ROUTE_LABEL_KEYS } = await import("@/components/settings/pages-settings");

    it("every matrix row is a real permission and every permission has a row", () => {
        const rows = PERMISSION_CATEGORIES.flatMap((c) => c.items.map((i) => i.key)).sort();
        expect(rows).toEqual([...Object.values(PERMISSIONS)].sort());
    });

    it("the Pages list covers every gated route", () => {
        expect(Object.keys(ROUTE_LABEL_KEYS).sort()).toEqual(Object.keys(ROUTE_PERMISSIONS).sort());
    });

    const keys = [
        ...PERMISSION_CATEGORIES.map((c) => `team.permCat.${c.id}`),
        ...Object.values(PERMISSIONS).map((p) => `team.perm.${p}`),
        ...Object.values(ROUTE_LABEL_KEYS),
        ...["admin", "employee", "viewer"].map((r) => `team.role.${r}`),
    ];
    for (const locale of ["en", "ar"] as const) {
        it(`${locale}: no missing key`, () => {
            expect(keys.filter((key) => !(key in translations[locale]))).toEqual([]);
        });
    }
});

describe("the WhatsApp messages hint", () => {
    it.each(["en", "ar"] as const)("%s: says the wallet pays for delivered messages, never that they are free", (locale) => {
        for (const key of ["customWa.hint", "androidApp.play.customWaHint"]) expect(translations[locale][key]).not.toMatch(/for free|مجان/);
        expect(translations[locale]["customWa.hint"]).toMatch(locale === "en" ? /paid from your wallet/ : /تنخصم من محفظتك/);
    });
});
