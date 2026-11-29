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
// Nothing is written back: the stored config stays as it is, and the
// change shows wherever the section renders.
// =====================================================================

import type { I18nString, LocaleCode } from "@scheniders/shared";

/** One rewrite of a field's shipped copy: what stores were seeded with,
 *  and what it says now (a language missing from `now` reads as unset). */
export interface CopyChange {
  was: I18nString;
  now: I18nString | undefined;
}

const LOCALES: readonly LocaleCode[] = ["ar", "en", "ku"];

function sameText(a: string | undefined, b: string | undefined): boolean {
  return typeof a === "string" && typeof b === "string" && a.trim() === b.trim();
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
