// =====================================================================
// What in a part is the merchant's own
// =====================================================================

import { atomsOf, fieldKind, isBase, isEmptyValue, isLookField, sameValue, type Atom, type Base } from "./fields";
import { isPlatformPhoto, isPlatformWord } from "./platform-words";

/** Where a part started, to tell what its shop changed since. */
export interface Origin {
    /** The part as the shop's look placed it. Null when the merchant added the
     *  part, or when the look the shop opened with is unknown. */
    was: Base | null;
    /** What the part says when it is added by hand. */
    blank: Base;
    /** False for a shop that never opened with our words (the store the first
     *  look was drawn from): everything it says is its own. */
    trustMarks: boolean;
}

export interface OwnFields {
    /** Fields holding the merchant's words, photos, links or picks. */
    content: Set<string>;
    /** Fields the merchant set another way or emptied: nothing of theirs to
     *  read, and still not to be undone by a new look. */
    settings: Set<string>;
}

const isOurs = (atom: Atom): boolean => (atom.kind === "photo" ? isPlatformPhoto(atom.value) : isPlatformWord(atom.value));

/** The fields of a part that are the merchant's: they move with the shop. The
 *  part's drawing is never in the list. */
export function ownFields(base: Base, origin: Origin): OwnFields {
    const own: OwnFields = { content: new Set(), settings: new Set() };
    const before = origin.was ?? origin.blank;
    // With the start unknown, only the merchant's own words tell a change.
    const known = origin.was !== null || !origin.trustMarks;
    for (const key of new Set([...Object.keys(base), ...Object.keys(before)])) {
        const is = base[key];
        const was = before[key];
        if (isLookField(key, is ?? was) || sameValue(is, was)) continue;
        if (holdsOwn(key, is, was, known, origin.trustMarks)) own.content.add(key);
        else if (known && (tookOut(key, is, was) || turned(key, is, was))) own.settings.add(key);
    }
    return own;
}

function holdsOwn(key: string, is: unknown, was: unknown, known: boolean, trustMarks: boolean): boolean {
    const before = new Set(atomsOf(was, key).map((a) => a.value));
    return atomsOf(is, key).some((atom) => {
        if (before.has(atom.value)) return false;
        // We never pick a product or a category for a shop, so a pick is the
        // merchant's; a link into the page itself belongs to the old look.
        if (atom.kind === "pick") return true;
        if (atom.kind === "link" && atom.value.startsWith("#")) return false;
        if (atom.kind === "link" && known) return true;
        return !trustMarks || !isOurs(atom);
    });
}

/** Something was said here and is not any more: a line emptied, a question
 *  taken off the list. The new look must not say it again. */
function tookOut(key: string, is: unknown, was: unknown): boolean {
    if (isEmptyValue(is)) return atomsOf(was, key).length > 0;
    return Array.isArray(is) && Array.isArray(was) && is.length < was.length;
}

/** A switch, a number or a choice that differs from where the part started.
 *  Lists are read by what they hold, above. */
function turned(key: string, is: unknown, was: unknown): boolean {
    if (isBase(is) && isBase(was)) {
        return Object.keys(is).some((k) => !isLookField(k, is[k]) && !sameValue(is[k], was[k]) && turned(k, is[k], was[k]));
    }
    return fieldKind(key) === "setting" && !Array.isArray(is) && !isBase(is) && !isEmptyValue(is);
}
