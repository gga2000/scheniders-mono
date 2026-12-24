/**
 * Iraqi governorates: recognizing them in customer addresses (Arabic, English,
 * Kurdish, common misspellings) and listing them in pickers.
 */

import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import type { Locale } from "@/lib/i18n";

// =============================================
// TYPES
// =============================================

export interface Governorate {
    code: string;       // Our standardized code (BGD, NAS, etc.)
    nameAr: string;     // Primary Arabic name
    nameEn: string;     // English name
    alternativeName?: string; // Well-known alternative Arabic name (e.g., الناصرية for ذي قار)
    alternativeNameEn?: string; // The same alternative name in Latin letters (Nasiriyah)
    aliases: string[];  // All variants: Arabic, English, Kurdish, common misspellings
}

// 🔍 Found fuzzy match, flag for review

// =============================================
// GOVERNORATE DATABASE - 19 Iraqi Governorates
// =============================================

export const GOVERNORATES: Governorate[] = [
    {
        code: 'BGD',
        nameAr: 'بغداد',
        nameEn: 'Baghdad',
        aliases: [
            'بغداد', 'البغداد', 'بغدان', 'بقداد', 'بغذاد',
            'baghdad', 'bagdad', 'bgd', 'بەغدا'
        ]
    },
    {
        code: 'NAS',
        nameAr: 'ذي قار',
        nameEn: 'Dhi Qar',
        alternativeName: 'الناصرية',
        alternativeNameEn: 'Nasiriyah',
        aliases: [
            'ذي قار', 'ذيقار', 'الناصرية', 'ناصرية', 'الناصريه', 'ناصريه',
            'nasiriyah', 'nasiriya', 'dhi qar', 'dhiqar', 'thi qar'
        ]
    },
    {
        code: 'DYL',
        nameAr: 'ديالى',
        nameEn: 'Diyala',
        alternativeName: 'بعقوبة',
        alternativeNameEn: 'Baqubah',
        aliases: [
            'ديالى', 'ديالا', 'دياله', 'بعقوبة', 'بعقوبه',
            'diyala', 'diyalah', 'baqubah', 'baquba'
        ]
    },
    {
        code: 'KOT',
        nameAr: 'واسط',
        nameEn: 'Wasit',
        alternativeName: 'الكوت',
        alternativeNameEn: 'Kut',
        aliases: [
            'واسط', 'كوت', 'الكوت', 'الكوت واسط',
            'wasit', 'kut', 'koot', 'al-kut'
        ]
    },
    {
        code: 'KRB',
        nameAr: 'كربلاء',
        nameEn: 'Karbala',
        aliases: [
            'كربلاء', 'كربلا', 'كربله', 'كربلة',
            'karbala', 'kerbala', 'kerbela', 'karbalaa'
        ]
    },
    {
        code: 'DOH',
        nameAr: 'دهوك',
        nameEn: 'Duhok',
        aliases: [
            'دهوك', 'دهوک', 'داهوك', 'دحوك',
            'duhok', 'dahuk', 'dohuk', 'دەھۆک'
        ]
    },
    {
        code: 'BBL',
        nameAr: 'بابل',
        nameEn: 'Babylon',
        alternativeName: 'الحلة',
        alternativeNameEn: 'Hillah',
        aliases: [
            'بابل', 'الحلة', 'حلة', 'الحله', 'حله', 'بابل الحلة',
            'babylon', 'babel', 'hilla', 'hillah', 'al-hilla'
        ]
    },
    {
        code: 'NJF',
        nameAr: 'النجف',
        nameEn: 'Najaf',
        aliases: [
            'النجف', 'نجف', 'الكوفة', 'كوفة', 'الكوفه',
            'najaf', 'al-najaf', 'kufa', 'kufah'
        ]
    },
    {
        code: 'BAS',
        nameAr: 'البصرة',
        nameEn: 'Basra',
        aliases: [
            'البصرة', 'بصرة', 'البصره', 'بصره',
            'basra', 'basrah', 'al-basra', 'بەسرە'
        ]
    },
    {
        code: 'ARB',
        nameAr: 'أربيل',
        nameEn: 'Erbil',
        aliases: [
            'أربيل', 'اربيل', 'أربيل', 'إربيل', 'هەولێر', 'هولير', 'هاولير',
            'erbil', 'irbil', 'arbil', 'hawler', 'hewler'
        ]
    },
    {
        code: 'KRK',
        nameAr: 'كركوك',
        nameEn: 'Kirkuk',
        aliases: [
            'كركوك', 'کرکوک', 'كركك',
            'kirkuk', 'kerkuk', 'کەرکووک'
        ]
    },
    {
        code: 'SAM',
        nameAr: 'المثنى',
        nameEn: 'Muthanna',
        alternativeName: 'السماوة',
        alternativeNameEn: 'Samawah',
        aliases: [
            'المثنى', 'مثنى', 'السماوة', 'سماوة', 'السماوه', 'سماوه',
            'muthanna', 'al-muthanna', 'samawah', 'samawa'
        ]
    },
    {
        code: 'SAH',
        nameAr: 'صلاح الدين',
        nameEn: 'Saladin',
        alternativeName: 'تكريت',
        alternativeNameEn: 'Tikrit',
        aliases: [
            'صلاح الدين', 'صلاحالدين', 'تكريت', 'تكريت صلاح الدين',
            'saladin', 'salahaddin', 'salah al-din', 'tikrit', 'tikreet'
        ]
    },
    {
        code: 'ANB',
        nameAr: 'الأنبار',
        nameEn: 'Anbar',
        alternativeName: 'الرمادي',
        alternativeNameEn: 'Ramadi',
        aliases: [
            'الأنبار', 'الانبار', 'أنبار', 'انبار', 'الرمادي', 'رمادي', 'الرماديه',
            'الفلوجة', 'فلوجة', 'الفلوجه',
            'anbar', 'al-anbar', 'ramadi', 'fallujah', 'falluja'
        ]
    },
    {
        code: 'SMH',
        nameAr: 'السليمانية',
        nameEn: 'Sulaymaniyah',
        aliases: [
            'السليمانية', 'سليمانية', 'السليمانيه', 'سليمانيه',
            'سلێمانی', 'سليماني',
            'sulaymaniyah', 'suleimaniya', 'slemani', 'slêmanî',
            'حلبجة', 'حلبجه', 'halabja', 'halabjah'
        ]
    },
    {
        code: 'MOS',
        nameAr: 'نينوى',
        nameEn: 'Nineveh',
        alternativeName: 'الموصل',
        alternativeNameEn: 'Mosul',
        aliases: [
            'نينوى', 'نينوا', 'موصل', 'الموصل', 'الموصول',
            'nineveh', 'ninawa', 'mosul', 'al-mosul', 'mûsil'
        ]
    },
    {
        code: 'DWN',
        nameAr: 'القادسية',
        nameEn: 'Qadisiyah',
        alternativeName: 'الديوانية',
        alternativeNameEn: 'Diwaniyah',
        aliases: [
            'القادسية', 'قادسية', 'الديوانية', 'ديوانية', 'الديوانيه', 'ديوانيه',
            'qadisiyah', 'qadisiyyah', 'diwaniyah', 'diwaniya', 'al-diwaniyah'
        ]
    },
    {
        code: 'AMA',
        nameAr: 'ميسان',
        nameEn: 'Maysan',
        alternativeName: 'العمارة',
        alternativeNameEn: 'Amarah',
        aliases: [
            'ميسان', 'عمارة', 'العمارة', 'العماره', 'عماره', 'عمارة ميسان',
            'maysan', 'amara', 'amarah', 'al-amarah'
        ]
    }
];

// =============================================
// TEXT NORMALIZATION
// =============================================

/**
 * Normalize Arabic text for comparison
 * - Removes diacritics (تشكيل)
 * - Normalizes similar characters (ی/ي, ک/ك, ە/ه)
 * - Trims and lowercases
 */
export function normalizeArabicText(text: string): string {
    if (!text) return '';

    return text
        // Remove Arabic diacritics (تشكيل)
        .replace(/[\u064B-\u065F\u0670]/g, '')
        // Normalize ی to ي
        .replace(/ی/g, 'ي')
        // Normalize ک to ك
        .replace(/ک/g, 'ك')
        // Normalize ە to ه
        .replace(/ە/g, 'ه')
        // Normalize أإآ to ا
        .replace(/[أإآ]/g, 'ا')
        // Normalize ة to ه
        .replace(/ة/g, 'ه')
        // Remove extra whitespace
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

// =============================================
// FUZZY MATCHING (Levenshtein Distance)
// =============================================

/**
 * Calculate Levenshtein distance between two strings
 */
export function levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= b.length; i++) {
        matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
        matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i - 1) === a.charAt(j - 1)) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1, // substitution
                    matrix[i][j - 1] + 1,     // insertion
                    matrix[i - 1][j] + 1      // deletion
                );
            }
        }
    }

    return matrix[b.length][a.length];
}

/**
 * Find closest governorate match using fuzzy matching
 */
export function findFuzzyMatch(input: string): { governorate: Governorate; distance: number } | null {
    const normalizedInput = normalizeArabicText(input);

    if (!normalizedInput || normalizedInput.length < 2) {
        return null;
    }

    let bestMatch: { governorate: Governorate; distance: number } | null = null;

    for (const gov of GOVERNORATES) {
        for (const alias of gov.aliases) {
            const normalizedAlias = normalizeArabicText(alias);
            const distance = levenshteinDistance(normalizedInput, normalizedAlias);

            // Only consider matches within 2 character distance
            // And the distance should be less than half the input length (avoid false positives)
            if (distance <= 2 && distance < normalizedInput.length / 2) {
                if (!bestMatch || distance < bestMatch.distance) {
                    bestMatch = { governorate: gov, distance };
                }
            }
        }
    }

    return bestMatch;
}

// =============================================
// GOVERNORATE LOOKUP
// =============================================

/**
 * Find exact governorate match from input text
 */
export function findExactGovernorate(input: string): Governorate | null {
    if (!input) return null;

    const normalizedInput = normalizeArabicText(input);

    for (const gov of GOVERNORATES) {
        // Check exact match with aliases
        for (const alias of gov.aliases) {
            if (normalizeArabicText(alias) === normalizedInput) {
                return gov;
            }
        }

        // Check if input CONTAINS the governorate name
        for (const alias of gov.aliases) {
            const normalizedAlias = normalizeArabicText(alias);
            if (normalizedAlias.length >= 3 && normalizedInput.includes(normalizedAlias)) {
                return gov;
            }
        }
    }

    return null;
}

/**
 * Extract governorate from address text (city, governorate_code, or address_details)
 */
export function extractGovernorate(
    city?: string,
    governorateCode?: string,
    addressDetails?: string
): { governorate: Governorate | null; confidence: 'high' | 'medium' | 'low'; source: string } {

    // 1. First try the governorate_code field (should be most reliable)
    if (governorateCode) {
        const normalizedCode = governorateCode.toUpperCase().trim();
        const govByCode = GOVERNORATES.find(g => g.code === normalizedCode);
        if (govByCode) {
            return { governorate: govByCode, confidence: 'high', source: 'governorate_code' };
        }
        // Also try matching code as alias
        const govByCodeAlias = findExactGovernorate(governorateCode);
        if (govByCodeAlias) {
            return { governorate: govByCodeAlias, confidence: 'high', source: 'governorate_code' };
        }
    }

    // 2. Try the city field
    if (city) {
        const govFromCity = findExactGovernorate(city);
        if (govFromCity) {
            return { governorate: govFromCity, confidence: 'high', source: 'city' };
        }

        // Try fuzzy match
        const fuzzyMatch = findFuzzyMatch(city);
        if (fuzzyMatch) {
            if (fuzzyMatch.distance === 0) {
                return { governorate: fuzzyMatch.governorate, confidence: 'high', source: 'city' };
            } else if (fuzzyMatch.distance === 1) {
                return { governorate: fuzzyMatch.governorate, confidence: 'medium', source: 'city_fuzzy' };
            } else {
                return { governorate: fuzzyMatch.governorate, confidence: 'low', source: 'city_fuzzy' };
            }
        }
    }

    // 3. Try address_details as last resort
    if (addressDetails) {
        const govFromAddress = findExactGovernorate(addressDetails);
        if (govFromAddress) {
            return { governorate: govFromAddress, confidence: 'medium', source: 'address_details' };
        }
    }

    return { governorate: null, confidence: 'low', source: 'none' };
}

/**
 * Get all governorate codes for dropdown
 */
export function getAllGovernorateCodes(): Array<{ code: string; nameAr: string; nameEn: string; alternativeName?: string }> {
    // Deduplicate by code
    const seen = new Set<string>();
    return GOVERNORATES
        .filter(g => {
            if (seen.has(g.code)) return false;
            seen.add(g.code);
            return true;
        })
        .map(g => ({
            code: g.code,
            nameAr: g.nameAr,
            nameEn: g.nameEn,
            alternativeName: g.alternativeName
        }));
}

/**
 * Where each governorate sits in a list the merchant picks from: the shared
 * Iraq list (packages/shared IRAQ_GOVERNORATES), the order the shop's own
 * checkout and its delivery-fee settings already use. Baghdad and Basra lead,
 * the two places most orders go (41% and 12% of live orders, 29 Nov 2026).
 * GOVERNORATES keeps its own order: address detection takes the first alias
 * that matches, so reordering it would change which governorate an address
 * resolves to.
 */
const PICK_ORDER = new Map<string, number>(IRAQ_GOVERNORATES.map((g, index) => [g.oms_code, index]));

/** The shared Iraq list's English names, by the code orders store. */
const SHARED_NAME_EN = new Map<string, string>(IRAQ_GOVERNORATES.map((g) => [g.oms_code, g.name_en]));

/** Every governorate once, in the order pickers list them (see PICK_ORDER). */
export function getGovernoratesInPickOrder(): Governorate[] {
    const rank = (gov: Governorate) => PICK_ORDER.get(gov.code) ?? PICK_ORDER.size;
    const seen = new Set<string>();
    return GOVERNORATES
        .filter((gov) => {
            if (seen.has(gov.code)) return false;
            seen.add(gov.code);
            return true;
        })
        .sort((a, b) => rank(a) - rank(b));
}

/**
 * A governorate's number in the pickers' list, from 1 (Baghdad 1, Basra 2...),
 * the number the order window's governorate list shows. Null for an unknown code.
 */
export function governorateNumber(code: string | null | undefined): number | null {
    if (!code) return null;
    const index = getGovernoratesInPickOrder().findIndex((gov) => gov.code === code.toUpperCase());
    return index === -1 ? null : index + 1;
}

/**
 * A governorate's name in the reader's language, as the pickers write it.
 * Arabic is the name `orders.city` stores. English is the shared Iraq list's
 * (packages/shared name_en), the name the order files (PDF, Excel, CSV), the
 * delivery-fee settings and the customer pages print, so a governorate picked
 * in the English app is listed under the same name in the file it lands in:
 * GOVERNORATES' own English names («Nineveh», «Babylon») are not those.
 */
export function governorateName(gov: Governorate, locale: Locale): string {
    if (locale !== 'en') return gov.nameAr;
    return SHARED_NAME_EN.get(gov.code) ?? gov.nameEn;
}

/**
 * A governorate as a picker names it, in the reader's language, with its
 * capital in parentheses where people often say the capital instead
 * (customers write «الناصرية» for ذي قار, and couriers list both):
 * «ذي قار (الناصرية)», "Dhi Qar (Nasiriyah)". A name that already is the
 * capital's gets no parentheses: the shared English name of القادسية is
 * "Diwaniyah".
 */
export function governoratePickLabel(gov: Governorate, locale: Locale): string {
    const name = governorateName(gov, locale);
    const capital = locale === 'en' ? gov.alternativeNameEn : gov.alternativeName;
    return capital && capital !== name ? `${name} (${capital})` : name;
}

/**
 * The one governorate <option> list for order forms (the new-order and
 * edit-order modals, and the dispatch desk's fix row): value is the Arabic
 * name stored in `orders.city`, label is the name with its capital
 * (governoratePickLabel) in the pick order. No numbers in front: they were
 * list positions with no meaning (no courier or postal code), and with every
 * label starting with a digit the select's type-to-jump could not find a
 * governorate by its name.
 */
export function getGovernorateSelectOptions(locale: Locale = 'ar'): Array<{ code: string; value: string; label: string }> {
    return getGovernoratesInPickOrder().map((gov) => ({
        code: gov.code,
        value: gov.nameAr,
        label: governoratePickLabel(gov, locale),
    }));
}

/**
 * Get governorate by code
 */
export function getGovernorateByCode(code: string): Governorate | undefined {
    return GOVERNORATES.find(g => g.code === code.toUpperCase());
}
