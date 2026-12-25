import { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
import { translations, type Locale } from "@/lib/i18n";
import { NAV_SECTIONS } from "@/lib/nav-sections";
import { PERMISSIONS } from "@/lib/permissions";
import { quickFindEntries, type QuickFindEntry } from "@/lib/quick-find";
import { QUICK_ANSWERS, type QuickAnswer } from "@/lib/support/quick-answers";

/** One thing the helper can explain. */
export type HelperTopic = Pick<QuickAnswer, "id" | "href" | "needs" | "pays"> & {
    title: { ar: string; en: string };
    /** What to do there; null when only the place is known. */
    steps: { ar: string; en: string } | null;
};

/** «الإعدادات › معلومات المتجر › اسم المتجر», in the words the screens use; a section and its only setting often share a name. */
function placeName({ kind, parent, label }: QuickFindEntry, language: Locale): string {
    const keys = [...(kind === "setting" ? ["nav.settings"] : []), ...(parent ? [parent] : []), label];
    return [...new Set(keys.map((key) => translations[language][key]))].join(" › ");
}

/**
 * The Help chat's written answers, then every page and setting the top search
 * knows, so a new page is one the helper can point to without a word added here.
 */
export const HELPER_TOPICS: readonly HelperTopic[] = [
    ...QUICK_ANSWERS.map(({ id, href, needs, pays, question, answer }) => ({ id, href, needs, pays, title: question, steps: answer })),
    ...quickFindEntries({
        sections: NAV_SECTIONS,
        // Its actions have written answers, or a page of their own here.
        canCreateOrder: false,
        canEditProducts: false,
        canLinkPrime: false,
        canOpenSettings: true,
        canSeeMoney: true,
        settingIcons: SETTINGS_SECTION_ICONS,
    })
        // Help, the theme and the language are buttons in the search, not places.
        .filter((entry) => entry.href !== "")
        .map((entry) => ({
            id: entry.id,
            href: entry.href,
            // Everyone may open the offers' pages, but this one shows what each creator is owed.
            ...(entry.href === "/offers/partners" ? { needs: PERMISSIONS.VIEW_FINANCIALS } : {}),
            title: { ar: placeName(entry, "ar"), en: placeName(entry, "en") },
            steps: null,
        })),
];
