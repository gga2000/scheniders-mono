import { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
import { translations, type Locale } from "@/lib/i18n";
import { NAV_SECTIONS } from "@/lib/nav-sections";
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
        // The two actions have written answers.
        canCreateOrder: false,
        canEditProducts: false,
        canOpenSettings: true,
        // This list is the same for everyone, and only some may see what creators are owed.
        canSeeMoney: false,
        // The Prime page itself is in the sidebar's sections.
        canLinkPrime: false,
        settingIcons: SETTINGS_SECTION_ICONS,
    })
        // Places only: what the search does itself (a filter, the theme) has no page to open.
        .filter((entry) => entry.kind !== "action" && !entry.command && !entry.quiet)
        .map((entry) => ({ id: entry.id, href: entry.href, title: { ar: placeName(entry, "ar"), en: placeName(entry, "en") }, steps: null })),
];
