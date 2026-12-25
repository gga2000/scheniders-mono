import { describe, expect, it } from "vitest";
import { Circle } from "lucide-react";
import { translations } from "@/lib/i18n";
import { NAV_SECTIONS } from "@/lib/nav-sections";
import { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
import { matchQuickFind, quickFindEntries, type QuickFindEntry } from "./quick-find";

const all = quickFindEntries({
    sections: NAV_SECTIONS,
    canCreateOrder: true,
    canEditProducts: true,
    canOpenSettings: true,
    settingIcons: SETTINGS_SECTION_ICONS,
});
const ar = (key: string) => (translations.ar as Record<string, string>)[key] ?? key;
const en = (key: string) => (translations.en as Record<string, string>)[key] ?? key;
const first = (query: string, t = ar) => matchQuickFind(query, all, t)[0]?.entry.href;

describe("quick find", () => {
    it("has words in both languages for every row, and one row per address", () => {
        for (const entry of all) {
            for (const key of [entry.label, ...(entry.parent ? [entry.parent] : [])]) {
                expect(ar(key), key).not.toBe(key);
                expect(en(key), key).not.toBe(key);
            }
        }
        expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
        const pages = all.filter((e) => e.kind === "page").map((e) => e.href);
        expect(new Set(pages).size).toBe(pages.length);
    });

    it("finds a page by its name, with or without «ال», and in the other language", () => {
        expect(first("التقارير")).toBe("/reports");
        expect(first("تقارير")).toBe("/reports");
        expect(first("reports")).toBe("/reports");
        expect(first("rep", en)).toBe("/reports");
        expect(first("طلب جديد")).toBe("/orders?new=1");
        expect(first("طباعة")).toBe("/printing");
        expect(first("الوسيط")).toBe("/settings?section=waseet&focus=waseet");
    });

    it("stays out of the way of order numbers, phones and single letters", () => {
        for (const query of ["0770", "٠٧٧٠", "4261207005", "ا", "", "  "]) expect(matchQuickFind(query, all, ar)).toEqual([]);
    });

    it("marks a keyword match as weak, so a perfume search is not answered with a label setting", () => {
        const matches = matchQuickFind("عطر", all, ar);
        expect(matches.length).toBeGreaterThan(0);
        expect(matches.every((m) => !m.strong)).toBe(true);
    });

    it("lets no customer's name open a place: «علي» is not the «على» of a label, nor «الاء» the start of «الإعلانات»", () => {
        const names = ["علي", "علي حسين", "الاء", "آلاء", "محمد", "حسين", "زينب", "فاطمة", "نور", "مصطفى", "كرار", "سجاد", "رقية", "صلاح", "Ali", "Noor", "Tim"];
        for (const name of names) {
            for (const t of [ar, en]) expect(matchQuickFind(name, all, t).filter((m) => m.strong).map((m) => m.entry.id), name).toEqual([]);
        }
        expect(matchQuickFind("علي", all, ar)).toEqual([]);
        // A setting asked for by the word it starts with still stands first.
        expect(matchQuickFind("الوسيط", all, ar)[0].strong).toBe(true);
    });

    it("matches word starts only", () => {
        const entry: QuickFindEntry = { id: "x", kind: "page", label: "Print desk", href: "/x", icon: Circle, keywords: [] };
        const same = (key: string) => key;
        expect(matchQuickFind("desk", [entry], same)).toHaveLength(1);
        expect(matchQuickFind("esk", [entry], same)).toEqual([]);
    });
});
