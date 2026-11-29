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

/** One rewrite of a field's shipped copy: what stores were seeded with,
 *  and what it says now (a language missing from `now` reads as unset). */
export interface CopyChange {
  was: I18nString;
  now: I18nString | undefined;
}

const LOCALES: readonly LocaleCode[] = ["ar", "en", "ku"];

/** Stored text compared the way a merchant sees it: line endings and
 *  surrounding spaces aside. */
function normalized(text: string): string {
  return text.replace(/\r\n/g, "\n").trim();
}

function sameText(a: string | undefined, b: string | undefined): boolean {
  return typeof a === "string" && typeof b === "string" && normalized(a) === normalized(b);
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
    const change = changes.find((c) => sameText(c.was[locale], text));
    if (!change) continue;
    next ??= { ...stored };
    const now = change.now?.[locale];
    if (typeof now === "string" && now.trim() !== "") next[locale] = now;
    else delete next[locale];
  }
  return next ?? stored;
}

/** Every field of a section whose shipped copy was rewritten: its text
 *  fields, and the text fields of a list's items (the thank-you steps),
 *  each with the rewrites it went through. An item is matched by its own
 *  text, so a merchant who removed or reordered items keeps their order. */
export interface ShippedCopy {
  fields?: Readonly<Record<string, readonly CopyChange[]>>;
  items?: Readonly<Record<string, Readonly<Record<string, readonly CopyChange[]>>>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Text in one or more languages, as a store holds it. */
function isI18nString(value: unknown): value is I18nString {
  return isRecord(value) && LOCALES.every((locale) => value[locale] === undefined || typeof value[locale] === "string");
}

/**
 * `props` as the section shows them: every field, and every field of a
 * list's items, still holding retired shipped copy reads as today's words
 * (currentCopy). Safe on stored data of any shape, since the editor and
 * the template planner hand over a stored base as it is: only text is
 * read, and anything else comes back untouched. Returns `props` itself
 * when nothing changes.
 */
export function withShippedCopy<T>(props: T, copy: ShippedCopy): T {
  if (!isRecord(props)) return props;
  const patch: Record<string, unknown> = {};
  let changed = false;
  for (const [field, changes] of Object.entries(copy.fields ?? {})) {
    const stored = props[field];
    if (!isI18nString(stored)) continue;
    const now = currentCopy(stored, changes);
    if (now === stored) continue;
    patch[field] = now;
    changed = true;
  }
  for (const [field, itemFields] of Object.entries(copy.items ?? {})) {
    const list = props[field];
    if (!Array.isArray(list)) continue;
    const items = list.map((item: unknown) => withShippedCopy(item, { fields: itemFields }));
    if (items.every((item, i) => item === list[i])) continue;
    patch[field] = items;
    changed = true;
  }
  return changed ? Object.assign({}, props, patch) : props;
}
