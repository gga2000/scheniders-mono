import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Circle } from "lucide-react";
import { STRINGS } from "@/lib/editor-i18n";
import { translations } from "@/lib/i18n";
import { NAV_SECTIONS } from "@/lib/nav-sections";
import { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
import { matchQuickFind, quickFindEntries, type QuickFindAccess, type QuickFindEntry } from "./quick-find";

const access: QuickFindAccess = {
    sections: NAV_SECTIONS,
    canCreateOrder: true,
    canEditProducts: true,
    canOpenSettings: true,
    canSeeMoney: true,
    settingIcons: SETTINGS_SECTION_ICONS,
};
const all = quickFindEntries(access);
/** What a shop that sells pieces only finds: its menu has no wholesale group. */
const piecesOnly = quickFindEntries({ ...access, sections: NAV_SECTIONS.filter((section) => section.titleKey !== "nav.groupWholesale") });
const ar = (key: string) => (translations.ar as Record<string, string>)[key] ?? key;
const en = (key: string) => (translations.en as Record<string, string>)[key] ?? key;
const first = (query: string, t = ar, entries = all) => matchQuickFind(query, entries, t)[0]?.entry.href;

describe("quick find", () => {
    it("has words in both languages for every row, and one row per address", () => {
        for (const entry of all) {
            for (const key of [entry.label, ...(entry.parent ? [entry.parent] : [])]) {
                expect(ar(key), key).not.toBe(key);
                expect(en(key), key).not.toBe(key);
            }
            // The place a row is in says something the row does not.
            if (entry.parent) for (const t of [ar, en]) expect(t(entry.parent), entry.id).not.toBe(t(entry.label));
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
        const names = [
            "علي", "علي حسين", "الاء", "آلاء", "محمد", "حسين", "حسن", "احمد", "عباس", "كاظم", "جعفر", "حيدر", "كرار", "سجاد", "مصطفى", "مرتضى", "موسى", "صلاح", "سلام", "سلمان", "ماجد", "رسول", "ابو علي",
            "زينب", "فاطمة", "نور", "رقية", "هدى", "هديل", "هدية", "ليلى", "منى", "سلمى", "بشرى", "ولاء", "وصال", "دعاء", "اسراء", "تقى", "نبأ", "ام محمد", "Ali", "Noor", "Tim", "Huda", "Lina", "Sara",
        ];
        for (const name of names) {
            for (const t of [ar, en]) expect(matchQuickFind(name, all, t).filter((m) => m.strong).map((m) => m.entry.id), name).toEqual([]);
        }
        // Nor do these find one at all: «هدى» is not «هدية», «ليلى» not the «ليلي» of the dark look.
        for (const name of ["علي", "هدى", "ليلى", "منى"]) expect(matchQuickFind(name, all, ar), name).toEqual([]);
        // A setting asked for by the word it starts with still stands first.
        expect(matchQuickFind("الوسيط", all, ar)[0].strong).toBe(true);
    });

    it("knows the words of a shop, not only the names on the pages", () => {
        const opens: Record<string, readonly string[]> = {
            "/printing": ["اطبع", "ليبل", "ستيكر", "لاصق", "طابعة", "printer"],
            "/products": ["سعر", "جرد", "نواقص", "باركود", "price"],
            "/products/price-list": ["اسعار", "قائمة اسعار", "جملة", "wholesale"],
            "/products?tab=categories": ["قسم"],
            "/offers": ["عروض", "حزمة"],
            "/offers/builder": ["عرض", "توصيل مجاني", "free delivery"],
            "/offers/codes": ["كود", "كود خصم", "كوبون", "الروابط", "coupon"],
            "/offers/partners": ["مؤثرين", "شركاء", "influencer"],
            "/offers/results": ["نتائج"],
            "/orders?new=1": ["مسودة", "draft"],
            "/orders": ["ارشيف"],
            "/orders/trash": ["سلة المحذوفات", "محذوف", "deleted"],
            "/returns": ["استبدال", "مرتجع", "exchange"],
            "/prime": ["برايم", "سايق", "دلفري", "driver"],
            "/finances": ["خسارة", "ملخص"],
            "/finances?tab=expenses": ["مصرف", "ايجار", "rent"],
            "/reports": ["مبيعات"],
            "/dashboard": ["زوار"],
            "/ads": ["انستا", "حملة"],
            "/store": ["رابط", "دومين", "domain"],
            "/store/edit": ["ثيم", "قالب"],
            "/store/edit?screen=pixels": ["بكسل", "تكتك", "pixel"],
            "/store/edit?page=home&tab=seo": ["كوكل", "seo"],
            "/store/edit?screen=free_gift": ["هدية"],
            "/store/edit?screen=custom_pages": ["صفحات مخصصة"],
            "/store/edit?page=about": ["من نحن", "about us"],
            "/store/edit?page=policy_returns": ["سياسة", "سياسة الارجاع", "refund policy"],
            "/settings?section=delivery-fees&focus=delivery-fees": ["سعر التوصيل", "اجور التوصيل", "اجور توصيل"],
            "/settings?section=waseet&focus=waseet": ["شركة التوصيل", "شركة ال"],
            "/settings?section=blacklist&focus=blacklist": ["بلوك"],
            "/settings?section=account&focus=sign-in": ["باسورد", "رمز"],
            "/settings?section=billing&focus=wallet": ["رصيد", "حوالة"],
            "/settings?section=vault&focus=vault-create": ["اكسل"],
            "/settings?section=messages&focus=templates": ["بوت"],
        };
        for (const [href, words] of Object.entries(opens)) for (const word of words) expect(first(word, ar, piecesOnly), word).toBe(href);
        for (const [t, words] of [[ar, ["مساعدة", "الدعم", "مشكلة"]], [en, ["help", "support", "problem"]]] as const) {
            for (const word of words) expect(matchQuickFind(word, all, t)[0]?.entry.id, word).toBe("help");
        }
    });

    it("opens the wholesale pages for a shop that sells wholesale, and never for another", () => {
        const opens: Record<string, readonly string[]> = {
            "/wholesale/shops": ["محلات", "ديون", "debts"],
            "/wholesale/lists": ["قوائم", "كراتين"],
            "/wholesale/money": ["حسابات المحلات", "دفعات"],
            "/wholesale/sides": ["موردين", "فاتورة"],
            "/wholesale/goods": ["جملة", "اسعار الجملة", "سعر الجملة"],
        };
        for (const [href, words] of Object.entries(opens)) for (const word of words) expect(first(word), word).toBe(href);
        expect(piecesOnly.filter((entry) => entry.href.startsWith("/wholesale"))).toEqual([]);
    });

    it("calls the editor's places what the editor calls them", () => {
        const names: Record<string, { en: string; ar: string }> = Object.fromEntries(
            Object.entries(STRINGS.page_tree).map(([key, words]) => [`editor:${key.replace(/^setting_/, "screen=").replace(/^page_/, "page=")}`, words]),
        );
        names["editor:page=home&tab=seo"] = STRINGS.command_center.tile_seo_label;
        const places = all.filter((e) => e.id.startsWith("editor:"));
        expect(places.length).toBeGreaterThan(0);
        for (const { id, label } of places) expect([en(label), ar(label)], id).toEqual([names[id]?.en, names[id]?.ar]);
    });

    it("leads only to screens the editor opens from a link", () => {
        const editor = readFileSync(join(__dirname, "../app/store/edit/page.tsx"), "utf8");
        const linked = /DEEP_LINK_SCREENS[^=]*= \[([^\]]*)\]/.exec(editor)?.[1] ?? "";
        const screens = all.flatMap((e) => new URL(e.href, "https://app").searchParams.get("screen") ?? []);
        expect(screens.length).toBeGreaterThan(0);
        for (const screen of screens) expect(linked, screen).toContain(`"${screen}"`);
    });

    it("offers what each person may use: creators' money, and linking Prime while it is not linked", () => {
        const ids = (over: Partial<QuickFindAccess>) => quickFindEntries({ ...access, ...over }).map((e) => e.id);
        expect(ids({})).toContain("/offers/partners");
        expect(ids({ canSeeMoney: false })).not.toContain("/offers/partners");
        expect(ids({ canSeeMoney: false })).toContain("/offers/codes");
        expect(ids({})).not.toContain("link-prime");
        const unlinked = quickFindEntries({ ...access, sections: NAV_SECTIONS.map((s) => ({ ...s, items: s.items.map((i) => (i.href === "/prime" ? { ...i, mark: "nav.primeLink" } : i)) })) });
        expect(unlinked.filter((e) => e.href === "/prime").map((e) => e.id)).toEqual(["link-prime"]);
        for (const word of ["برايم", "سايق", "prime"]) expect(matchQuickFind(word, unlinked, ar)[0]?.entry.id, word).toBe("link-prime");
        // Without a page no word leads into it.
        const noStore = quickFindEntries({ ...access, sections: NAV_SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => i.href !== "/store" && i.href !== "/orders" && i.href !== "/offers") })) });
        expect(noStore.filter((e) => /^\/(store|orders|offers)/.test(e.href) && e.kind !== "action")).toEqual([]);
    });

    it("matches word starts only", () => {
        const entry: QuickFindEntry = { id: "x", kind: "page", label: "Print desk", href: "/x", icon: Circle, keywords: [] };
        const same = (key: string) => key;
        expect(matchQuickFind("desk", [entry], same)).toHaveLength(1);
        expect(matchQuickFind("esk", [entry], same)).toEqual([]);
    });
});
