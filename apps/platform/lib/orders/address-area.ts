/**
 * The area name at the head of a typed address, for the order card (Ali:
 * "make the first word the area name bold"). Customers write the area first
 * («الكريعات الكويتي قرب حسينية ابي تراب»), but often behind a word that
 * names its kind («محلة 652، زقاق 17», «حي الجهاد», «مدينة الصدر قطاع 9»,
 * «ابو غريب ...»): a kind word alone says nothing, so the word after it
 * belongs to the area too. A leading city name the card already shows
 * («بغداد الدورة ...») is skipped.
 */

/** Words that name a kind of place, or a name that is two words («ابو غريب»). */
const JOINS_NEXT = new Set([
    "محلة", "محله", "حي", "حى", "شارع", "قضاء", "ناحية", "ناحيه", "مدينة", "مدينه",
    "مجمع", "طريق", "منطقة", "منطقه", "قرية", "قريه", "قطاع", "ابو", "أبو", "ابي", "أبي", "ام", "أم",
]);

/** Marks that end the first part of an address («حي اور - قرب جامع»). */
const PART_END = /[،,\-–—/|]/;

function sameName(a: string, b: string): boolean {
    const fold = (s: string) => s.trim().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    return fold(a) !== "" && fold(a) === fold(b);
}

export interface AddressArea {
    /** The area, shown bold. Empty when the address is empty. */
    area: string;
    /** What follows the area, shown quiet. */
    rest: string;
}

export function addressArea(details: string | null | undefined, city?: string | null): AddressArea {
    let text = (details ?? "").replace(/\s+/g, " ").trim();
    if (!text) return { area: "", rest: "" };

    // «بغداد الدورة ...»: the city sits on the line above, so the area is what comes after it.
    const firstWord = text.split(" ")[0].replace(PART_END, "");
    if (city && sameName(firstWord, city) && text.length > firstWord.length) {
        const after = text.slice(text.indexOf(firstWord) + firstWord.length).replace(/^[\s،,\-–—/|]+/, "");
        if (after) text = after;
    }

    const cut = text.search(PART_END);
    const head = (cut === -1 ? text : text.slice(0, cut)).trim();
    const words = head.split(" ").filter(Boolean);
    if (words.length === 0) return { area: text, rest: "" };

    const take = JOINS_NEXT.has(words[0]) && words.length > 1 ? 2 : 1;
    const area = words.slice(0, take).join(" ");
    const rest = text.slice(text.indexOf(area) + area.length).replace(/^[\s،,\-–—/|]+/, "").trim();
    return { area, rest };
}

/**
 * Words that start the "near what" part of an address («قرب جامع الرحمن»,
 * «مقابل مدرسة النور», «خلف سوق الخضار»): 45% of a month's addresses have
 * one. Everything from that word on is the landmark.
 */
const LANDMARK_START = /(^|[\s،,\-–—/|])(قرب|قريب|مقابل|خلف|جنب|بجانب|جانب|يم|مجاور|نزلة)(?=\s)/;

export interface AddressParts {
    /** The area, shown bold. Empty when the address is empty. */
    area: string;
    /** What lies between the area and the landmark (street, alley, house), shown quiet. */
    street: string;
    /** The nearest landmark, from its «قرب / مقابل / خلف» word on. Empty when there is none. */
    landmark: string;
}

/**
 * An address in the three steps the card shows (Ali, round 13, "route"):
 * area, then street, then the nearest landmark. An address that starts with
 * the landmark word keeps it as the area, so the card is never left blank.
 */
export function addressParts(details: string | null | undefined, city?: string | null): AddressParts {
    const text = (details ?? "").replace(/\s+/g, " ").trim();
    const match = LANDMARK_START.exec(text);
    const at = match ? match.index + match[1].length : -1;
    const before = at > 0 ? text.slice(0, at).replace(/[\s،,\-–—/|]+$/, "") : text;
    const landmark = at > 0 && before ? text.slice(at).replace(/[\s،,\-–—/|]+$/, "").trim() : "";
    const { area, rest } = addressArea(landmark ? before : text, city);
    return { area, street: rest, landmark };
}
