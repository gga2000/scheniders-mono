// =====================================================================
// Shipped copy — the platform's words inside a store's stored props
// =====================================================================
// A template seeds every section with its defaultProps, so a store keeps
// the copy it was created with: rewriting a default alone reaches new
// stores only. A field whose stored text is exactly what the platform
// once shipped is still the platform's words, not the merchant's, so it
// reads as today's copy. Any other text is the merchant's and is shown
// as stored. Matched per language: a merchant who rewrote the Arabic and
// left the English keeps their Arabic while the English moves on.
//
// No stored config is rewritten: a store keeps what it holds until the
// merchant edits the section. Everything that reads a stored base reads it
// through the section's `withCurrentCopy` (SectionDefinition): the render,
// the editor's form (the merchant sees and edits the words shoppers see,
// so an edit saves those, never the old seeded text) and the template
// upgrade planner (an untouched section is not taken for one the merchant
// edited).
// =====================================================================

import type { I18nString, LocaleCode } from "@scheniders/shared";
import { seededTextKey } from "@scheniders/shared/service-promises";

/** One rewrite of a field's shipped copy: what stores were seeded with,
 *  and what it says now (a language missing from `now` reads as unset). */
export interface CopyChange {
  was: I18nString;
  now: I18nString | undefined;
}

const LOCALES: readonly LocaleCode[] = ["ar", "en", "ku"];

/** Stored text compared the way a merchant sees it (seededTextKey): line
 *  endings, surrounding spaces and the digit form aside, since a store
 *  seeded before 16 Nov 2026 holds the same words in Arabic-Indic digits. */
function sameText(a: string | undefined, b: string | undefined): boolean {
  return typeof a === "string" && typeof b === "string" && seededTextKey(a) === seededTextKey(b);
}

/** Whether every language the retired copy had is still held as seeded. */
function matchesSeed(stored: I18nString, change: CopyChange): boolean {
  return LOCALES.every((l) => change.was[l] === undefined || sameText(change.was[l], stored[l]));
}

/**
 * `stored` with every language that still holds retired shipped copy
 * replaced by today's words. Returns `stored` itself when nothing changes,
 * so a merchant's own text is the very object they saved.
 */
export function currentCopy(
  stored: I18nString | undefined,
  changes: readonly CopyChange[],
): I18nString | undefined {
  if (!stored) return stored;
  let next: I18nString | null = null;
  for (const locale of LOCALES) {
    const text = stored[locale];
    // A language the seed never had (a store made before Kurdish copy) and
    // the store left unset reads as today's words once the rest of the
    // seeded text has moved on: nothing the merchant wrote is replaced.
    const change =
      text === undefined
        ? changes.find((c) => c.was[locale] === undefined && c.now?.[locale] !== undefined && matchesSeed(stored, c))
        : changes.find((c) => sameText(c.was[locale], text));
    if (!change) continue;
    next ??= { ...stored };
    const now = change.now?.[locale];
    if (typeof now === "string" && now.trim() !== "") next[locale] = now;
    else delete next[locale];
  }
  return next ?? stored;
}

/** One rewrite of a list item's shipped copy as a whole: the fields it was
 *  seeded with, and what each says now (a field or language missing from
 *  `now` reads as unset). For a generic title whose new words depend on
 *  what was under it («الضمان» over a warranty), so the title moves on
 *  only together with its seeded body. */
export interface ItemChange {
  was: Readonly<Record<string, I18nString>>;
  now: Readonly<Record<string, I18nString | undefined>>;
}

/** A list item as the platform seeded it: its text fields, as stored. */
export type SeededItem = Readonly<Record<string, I18nString>>;

/** Every field of a section whose shipped copy was rewritten, each with
 *  the rewrites it went through:
 *  - `fields`: the section's own text fields;
 *  - `items`: the text fields of a list's items (the thank-you steps);
 *  - `itemSets`: whole-item rewrites of a list's items, tried before the
 *    per-field ones;
 *  - `retired`: items a list was seeded with that the platform no longer
 *    ships at all, a claim nothing backs (the checkout's «بائع موثّق»).
 *    An item still holding one loses that text, one language at a time;
 *    left with no text, it is gone from the end of the list and keeps its
 *    place before an item that stays, since the preview's inline editing
 *    names an item by its index in the stored list (the render shows no
 *    item without text);
 *  - `lists`: a list of texts (the marquee's messages);
 *  - `nested`: an object's fields (the FAQ's contact card).
 *  An item is matched by its own text, so a merchant who removed or
 *  reordered items keeps their order. */
export interface ShippedCopy {
  fields?: Readonly<Record<string, readonly CopyChange[]>>;
  items?: Readonly<Record<string, Readonly<Record<string, readonly CopyChange[]>>>>;
  itemSets?: Readonly<Record<string, readonly ItemChange[]>>;
  retired?: Readonly<Record<string, readonly SeededItem[]>>;
  lists?: Readonly<Record<string, readonly CopyChange[]>>;
  nested?: Readonly<Record<string, ShippedCopy>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Text in one or more languages, as a store holds it. */
function isI18nString(value: unknown): value is I18nString {
  return isRecord(value) && LOCALES.every((locale) => value[locale] === undefined || typeof value[locale] === "string");
}

/** `item` with every language in which all of a change's fields still
 *  hold their seeded text rewritten as a whole. `item` itself when none. */
function withItemChanges(item: unknown, changes: readonly ItemChange[]): unknown {
  if (!isRecord(item)) return item;
  let next: Record<string, unknown> | null = null;
  for (const locale of LOCALES) {
    const current = next ?? item;
    const change = changes.find((c) =>
      Object.entries(c.was).every(([field, was]) => {
        const stored = current[field];
        return isI18nString(stored) && sameText(was[locale], stored[locale]);
      }),
    );
    if (!change) continue;
    next ??= { ...item };
    for (const [field, now] of Object.entries(change.now)) {
      const stored = next[field];
      const text: I18nString = isI18nString(stored) ? { ...stored } : {};
      const word = now?.[locale];
      if (typeof word === "string" && word.trim() !== "") text[locale] = word;
      else delete text[locale];
      next[field] = text;
    }
  }
  return next ?? item;
}

/** A retired item as a whole-item rewrite: each of its fields unset. */
function retirement(was: SeededItem): ItemChange {
  return { was, now: Object.fromEntries(Object.keys(was).map((field) => [field, undefined])) };
}

/** Whether `item` holds any text, in any language. */
function hasText(item: unknown): boolean {
  return (
    isRecord(item) &&
    Object.values(item).some(
      (value) => isI18nString(value) && LOCALES.some((locale) => (value[locale] ?? "").trim() !== ""),
    )
  );
}

/** `list` with each entry mapped, or `list` itself when none changed. */
function mapList(list: unknown[], map: (entry: unknown) => unknown): unknown[] {
  const next = list.map(map);
  return next.every((entry, i) => entry === list[i]) ? list : next;
}

/** A list's items as the section shows them: retired items read without
 *  their text, those left with none at the end of the list gone, then the
 *  rewrites. `list` itself when nothing changes. */
function itemsAsShown(
  list: unknown[],
  retired: readonly SeededItem[],
  itemSets: readonly ItemChange[],
  itemFields: Readonly<Record<string, readonly CopyChange[]>> | undefined,
): unknown[] {
  const retirements = retired.map(retirement);
  const gone: boolean[] = [];
  const read = list.map((item) => {
    const kept = withItemChanges(item, retirements);
    gone.push(kept !== item && !hasText(kept));
    const whole = withItemChanges(kept, itemSets);
    return itemFields ? withShippedCopy(whole, { fields: itemFields }) : whole;
  });
  let end = read.length;
  while (end > 0 && gone[end - 1]) end--;
  const next = read.slice(0, end);
  return next.length === list.length && next.every((entry, i) => entry === list[i]) ? list : next;
}

/**
 * `props` as the section shows them: every field, every field of a list's
 * items, every text of a list and every field of a nested object still
 * holding retired shipped copy reads as today's words (currentCopy), and
 * an item no longer shipped reads as gone (`retired`). Safe
 * on stored data of any shape, since the editor and the template planner
 * hand over a stored base as it is: only text is read, and anything else
 * comes back untouched. Returns `props` itself when nothing changes.
 */
export function withShippedCopy<T>(props: T, copy: ShippedCopy): T {
  if (!isRecord(props)) return props;
  const patch: Record<string, unknown> = {};
  let changed = false;
  const set = (field: string, value: unknown) => {
    if (value === props[field]) return;
    patch[field] = value;
    changed = true;
  };
  for (const [field, changes] of Object.entries(copy.fields ?? {})) {
    const stored = props[field];
    if (isI18nString(stored)) set(field, currentCopy(stored, changes));
  }
  const listFields = new Set([
    ...Object.keys(copy.items ?? {}),
    ...Object.keys(copy.itemSets ?? {}),
    ...Object.keys(copy.retired ?? {}),
  ]);
  for (const field of listFields) {
    const list = props[field];
    if (!Array.isArray(list)) continue;
    set(field, itemsAsShown(list, copy.retired?.[field] ?? [], copy.itemSets?.[field] ?? [], copy.items?.[field]));
  }
  for (const [field, changes] of Object.entries(copy.lists ?? {})) {
    const list = props[field];
    if (!Array.isArray(list)) continue;
    set(
      field,
      mapList(list, (entry) => (isI18nString(entry) ? currentCopy(entry, changes) : entry)),
    );
  }
  for (const [field, nested] of Object.entries(copy.nested ?? {})) {
    set(field, withShippedCopy(props[field], nested));
  }
  return changed ? Object.assign({}, props, patch) : props;
}
