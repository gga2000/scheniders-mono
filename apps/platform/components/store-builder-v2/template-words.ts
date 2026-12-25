// =====================================================================
// What a page template's card says, in the editor's language
// =====================================================================
// Two places offer the same templates: the window behind «ابدي من قالب» and
// the shelf an empty page shows in the rail. Both read their words here.
// =====================================================================

import type { I18nString, LocaleCode } from "@scheniders/shared";
import { getManifestEntry, sectionDisplayName } from "@/lib/sections-manifest";
import type { PageTemplate } from "@/lib/page-templates";

/** A section's name as the left rail shows it, never its code. */
export function sectionName(type: string, locale: LocaleCode): string {
    const entry = getManifestEntry(type);
    return entry ? sectionDisplayName(entry, locale) : type;
}

/** The card's summary is its real section list, so it can never promise
 *  a section the template does not hold. */
export function sectionList(template: PageTemplate, locale: LocaleCode): string {
    const names = template.sections.map((s) => sectionName(s.type, locale));
    return new Intl.ListFormat(locale, { type: "conjunction" }).format(names);
}

/** The template's name, in English while the editor's language has none. */
export function templateName(template: PageTemplate, locale: LocaleCode): string {
    const name: I18nString = template.name_i18n;
    return name[locale] || name.en || template.id;
}
